import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runNineGridSync } from './sync-nine-grid.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const platformDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(platformDir, '..');
const localDir = path.join(platformDir, '.local');
const configPath = path.join(localDir, 'daily-report-config.json');
const hermesBin = '/Users/qjh/.local/bin/hermes';

function shanghaiTodayIso() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function getArgValue(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && idx + 1 < process.argv.length) return process.argv[idx + 1];
  const prefix = `${flag}=`;
  const eq = process.argv.find((a) => a.startsWith(prefix));
  return eq ? eq.slice(prefix.length) : null;
}

function runCmd(cmd, args, cwd = repoRoot) {
  return execFileSync(cmd, args, {
    cwd,
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PATH: `/opt/homebrew/bin:/usr/local/bin:/Users/qjh/.local/bin:${process.env.PATH || ''}`,
    },
  });
}

function notifyMac(title, message) {
  try {
    const safeTitle = title.replace(/"/g, '\\"');
    const safeMsg = message.replace(/"/g, '\\"');
    execFileSync('osascript', ['-e', `display notification "${safeMsg}" with title "${safeTitle}"`], {
      stdio: 'ignore',
    });
  } catch {
    // ignore
  }
}

function sendViaHermesWeixin(target, messageText, pdfStagePaths = []) {
  const bin = fs.existsSync(hermesBin) ? hermesBin : 'hermes';
  const mediaLines = pdfStagePaths.map((p) => `MEDIA:${p}`);
  const payload = [messageText.trim(), ...mediaLines].filter(Boolean).join('\n');
  const out = runCmd(bin, ['send', '--to', target || 'weixin', '--json', payload], repoRoot);
  return JSON.parse(out.trim());
}

async function sendViaWecomWebhook(webhookUrl, messageText, pdfPaths = []) {
  if (!webhookUrl) return { ok: false, reason: 'no_webhook' };
  const textRes = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ msgtype: 'text', text: { content: messageText } }),
  });
  const textJson = await textRes.json();
  if (textJson.errcode !== 0) {
    throw new Error(`WeCom text error: ${JSON.stringify(textJson)}`);
  }

  const keyMatch = webhookUrl.match(/[?&]key=([^&]+)/);
  if (keyMatch) {
    const uploadUrl = `https://qyapi.weixin.qq.com/cgi-bin/webhook/upload_media?key=${keyMatch[1]}&type=file`;
    for (const filePath of pdfPaths) {
      const form = new FormData();
      const bytes = fs.readFileSync(filePath);
      form.append('media', new Blob([bytes], { type: 'application/pdf' }), path.basename(filePath));
      const upRes = await fetch(uploadUrl, { method: 'POST', body: form });
      const upJson = await upRes.json();
      if (upJson.errcode !== 0 || !upJson.media_id) {
        throw new Error(`WeCom upload error: ${JSON.stringify(upJson)}`);
      }
      const sendRes = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ msgtype: 'file', file: { media_id: upJson.media_id } }),
      });
      const sendJson = await sendRes.json();
      if (sendJson.errcode !== 0) {
        throw new Error(`WeCom file send error: ${JSON.stringify(sendJson)}`);
      }
    }
  }
  return { ok: true };
}

function parseMarkerJson(stdout, prefix) {
  const line = stdout
    .split(/\r?\n/)
    .reverse()
    .find((l) => l.startsWith(prefix));
  if (!line) throw new Error(`未在子进程输出中找到 ${prefix}`);
  return JSON.parse(line.slice(prefix.length));
}

async function main() {
  const todayIso = getArgValue('--date') || shanghaiTodayIso();
  const requireToday = process.argv.includes('--require-today');
  const skipPush = process.argv.includes('--skip-push') || process.argv.includes('--dry-run');
  const skipWechat = process.argv.includes('--skip-wechat') || process.argv.includes('--dry-run');
  const skipNineGrid = process.argv.includes('--skip-nine-grid');
  const forceWeekly = process.argv.includes('--weekly');
  const investorsArg = getArgValue('--investors');

  const cfg = fs.existsSync(configPath)
    ? JSON.parse(fs.readFileSync(configPath, 'utf-8'))
    : { wechatTarget: 'weixin', wecomWebhookUrl: '' };

  console.log(
    `[daily:pipeline] Starting run (targetDate=${todayIso}, requireToday=${requireToday}, skipPush=${skipPush}, skipWechat=${skipWechat}, skipNineGrid=${skipNineGrid})`
  );

  // 0. 从 GitHub 远端加密管理库拉取最新的每日日报推送名单（若网页端刚修改并直推至 GitHub，自动同步到本地配置）
  try {
    const cfgSyncOut = runCmd('pnpm', ['run', 'report-config:sync'], platformDir);
    const cfgSync = parseMarkerJson(cfgSyncOut, 'REPORT_CONFIG_SYNC_JSON=');
    if (cfgSync.updated) {
      console.log(
        `[daily:pipeline] Synced updated report config from GitHub vault: investors=${JSON.stringify(cfgSync.dailyInvestorIds)}, updatedAt=${cfgSync.updatedAt}`
      );
    }
  } catch (err) {
    console.warn(
      '[daily:pipeline] [WARN] Report config sync from vault skipped:',
      err instanceof Error ? err.message : String(err)
    );
  }

  // 1. 同步中信 / 中泰 AI更新 Excel 到本地私有主账本（先单独做 Excel 同步以快速通过交易日闸门）
  const syncOut = runCmd('node', ['scripts/sync-futures-excel.mjs', '--skip-nine-grid'], platformDir);
  const syncSummary = parseMarkerJson(syncOut, 'SYNC_SUMMARY_JSON=');
  console.log(
    `[daily:pipeline] Excel synced: prev=${syncSummary.prevSnapshotDate} -> new=${syncSummary.newSnapshotDate}, excelMax=${syncSummary.excelMaxDate}, addedDays=${syncSummary.totalAddedDays}`
  );

  // 2. 同步更新九宫格演示组合数据（NINE-01 ~ NINE-09），akshare 异常时保留原值不阻断实盘推送
  let nineGridSummary = { ok: true, skipped: true };
  if (!skipNineGrid) {
    console.log('[daily:pipeline] Syncing nine-grid demo portfolio (akshare)...');
    try {
      nineGridSummary = runNineGridSync({
        dryRun: false,
        date: todayIso,
        echoOutput: true,
      });
      console.log(
        `[daily:pipeline] Nine-grid synced: ${nineGridSummary.prevLastDate} -> ${nineGridSummary.newLastDate}, addedDays=${nineGridSummary.addedDays}, portfolio=¥${nineGridSummary.portfolioValue} (${nineGridSummary.portfolioReturnPct}%)`
      );
    } catch (err) {
      const stderr = err?.stderr ? String(err.stderr).trim() : '';
      const errMsg = stderr || (err instanceof Error ? err.message : String(err));
      console.warn(
        `[daily:pipeline] [WARN] Nine-grid sync failed (keeping existing demo history, continuing real vault & reports): ${errMsg}`
      );
      nineGridSummary = { ok: false, skipped: false, error: errMsg };
    }
  }

  // 3. 严格交易日检查：如果开启 --require-today 且 Excel 中尚无今日数据，跳过实盘日报生成；
  //    但若今日九宫格已有新交易日数据，仍自动重建并推送 demo.json / vault，确保九宫格每日准时上新。
  if (requireToday && syncSummary.excelMaxDate !== todayIso) {
    let demoPushedCommit = null;
    const nineGridUpdated = Boolean(
      nineGridSummary?.ok &&
        !nineGridSummary?.skipped &&
        (nineGridSummary?.addedDays > 0 || nineGridSummary?.changed)
    );

    if (nineGridUpdated) {
      console.log('[daily:pipeline] Futures Excel unchanged, publishing nine-grid demo update only...');
      runCmd('pnpm', ['run', 'vault:migrate'], platformDir);
      runCmd('pnpm', ['run', 'test'], platformDir);
      if (!skipPush) {
        const dirty = runCmd('git', ['status', '--porcelain', 'data/vault', 'data/demo.json'], repoRoot).trim();
        if (dirty) {
          runCmd('git', ['add', 'data/vault', 'data/demo.json'], repoRoot);
          const stagedCheck = runCmd('git', ['diff', '--cached', '--diff-filter=AM', '--name-only'], repoRoot);
          if (/(^|\/)(latest\.json|latest\.backup\.json)$|platform\/\.local\//.test(stagedCheck)) {
            runCmd('git', ['reset'], repoRoot);
            throw new Error('安全熔断：检测到敏感明文文件被暂存，已中止提交');
          }
          runCmd('git', ['commit', '-m', `每日自动同步九宫格演示数据 (${nineGridSummary.newLastDate || todayIso})`], repoRoot);
          try {
            runCmd('git', ['-c', 'http.version=HTTP/1.1', 'pull', '--rebase', '--autostash', 'origin', 'main'], repoRoot);
          } catch {
            // ignore if offline; push below will surface real error
          }
          runCmd('git', ['-c', 'http.version=HTTP/1.1', 'push', 'origin', 'main'], repoRoot);
          demoPushedCommit = runCmd('git', ['rev-parse', '--short', 'HEAD'], repoRoot).trim();
          console.log(`[daily:pipeline] Pushed nine-grid update ${demoPushedCommit} to GitHub origin/main.`);
          try {
            execFileSync('git', ['-c', 'http.version=HTTP/1.1', 'push', 'gitee', 'main'], {
              cwd: repoRoot,
              stdio: 'pipe',
              timeout: 30_000,
              env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
            });
            console.log(`[daily:pipeline] Also synced ${demoPushedCommit} directly to Gitee from local network.`);
          } catch {
            // 无本地 Gitee 凭据时静默交由 GitHub Actions sync-gitee.yml 处理
          }
        }
      }
    }

    const demoNote = nineGridUpdated
      ? `九宫格演示组合已同步更新至 ${nineGridSummary.newLastDate}${demoPushedCommit ? ` 并推送上线（${demoPushedCommit}）` : ''}。`
      : '本次已跳过平台推送与日报生成。';
    const notice = `恺皓资本日报提醒 (${todayIso})：截至 19:00 未在「期货监控报告（中信/中泰期货 日报）」中检测到今日新结算日报（当前最新日期为 ${syncSummary.excelMaxDate || '未知'}），可能为休市日或监控中心结算单尚未下载，已跳过实盘日报生成。${demoNote}`;
    console.log(`[daily:pipeline] Freshness gate triggered: ${notice}`);
    if (!skipWechat) {
      try {
        sendViaHermesWeixin(cfg.wechatTarget || 'weixin', notice, []);
        console.log('[daily:pipeline] Sent skip notice via Hermes Weixin.');
      } catch (err) {
        console.warn('[daily:pipeline] Failed to send skip notice via Weixin:', err?.message || err);
        notifyMac('恺皓资本日报提醒', notice);
      }
    }
    return;
  }

  const effectiveDate =
    [syncSummary.newSnapshotDate, nineGridSummary?.globalSnapshotDate]
      .filter(Boolean)
      .sort()
      .at(-1) || todayIso;

  // 4. 重新加密生成零明文 data/vault/ 与 data/demo.json（复用固定 DEK/slotId）
  console.log('[daily:pipeline] Rebuilding zero-plaintext encrypted vault...');
  runCmd('pnpm', ['run', 'vault:migrate'], platformDir);

  // 4. 运行自动化回归测试，确保零明文与全部 6 个账号密文可正常解密
  console.log('[daily:pipeline] Running Vitest vault & reconciliation guard...');
  runCmd('pnpm', ['run', 'test'], platformDir);

  // 5. 自动提交并推送到 GitHub main（自动触发 GitHub Pages 部署 + Sync to Gitee）
  let pushedCommit = null;
  if (!skipPush) {
    const dirty = runCmd('git', ['status', '--porcelain', 'data/vault', 'data/demo.json'], repoRoot).trim();
    if (dirty) {
      runCmd('git', ['add', 'data/vault', 'data/demo.json'], repoRoot);
      const stagedCheck = runCmd('git', ['diff', '--cached', '--diff-filter=AM', '--name-only'], repoRoot);
      if (/(^|\/)(latest\.json|latest\.backup\.json)$|platform\/\.local\//.test(stagedCheck)) {
        runCmd('git', ['reset'], repoRoot);
        throw new Error('安全熔断：检测到敏感明文文件被暂存，已中止提交');
      }
      const commitMsg =
        nineGridSummary?.ok && !nineGridSummary?.skipped && nineGridSummary?.addedDays > 0
          ? `每日自动同步加密账目与九宫格 (${effectiveDate})`
          : `每日自动同步加密账目 (${effectiveDate})`;
      runCmd('git', ['commit', '-m', commitMsg], repoRoot);
      try {
        runCmd('git', ['-c', 'http.version=HTTP/1.1', 'pull', '--rebase', '--autostash', 'origin', 'main'], repoRoot);
      } catch {
        // ignore if offline; push below will surface real error
      }
      runCmd('git', ['-c', 'http.version=HTTP/1.1', 'push', 'origin', 'main'], repoRoot);
      pushedCommit = runCmd('git', ['rev-parse', '--short', 'HEAD'], repoRoot).trim();
      console.log(`[daily:pipeline] Pushed ${pushedCommit} to GitHub origin/main (auto-deploys Pages & triggers Gitee mirror).`);
      // 若本机已保存 Gitee 推送凭据，顺手从国内网络直推 Gitee（秒级完成，不受海外限速影响）
      try {
        execFileSync('git', ['-c', 'http.version=HTTP/1.1', 'push', 'gitee', 'main'], {
          cwd: repoRoot,
          stdio: 'pipe',
          timeout: 30_000,
          env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
        });
        console.log(`[daily:pipeline] Also synced ${pushedCommit} directly to Gitee from local network.`);
      } catch {
        // 无本地 Gitee 凭据时静默交由 GitHub Actions sync-gitee.yml 处理
      }
    } else {
      console.log('[daily:pipeline] No changes in data/vault or data/demo.json, skipping git push.');
    }
  } else {
    console.log('[daily:pipeline] --skip-push active, skipping git commit/push.');
  }

  // 6. 使用与网页端完全一致的模板静默渲染 PDF 日报（及周五周报）
  const renderArgs = ['run', 'reports:render', '--', `--date=${effectiveDate}`];
  if (forceWeekly) renderArgs.push('--weekly');
  if (investorsArg) renderArgs.push(`--investors=${investorsArg}`);
  const renderOut = runCmd('pnpm', renderArgs, platformDir);
  const reportSummary = parseMarkerJson(renderOut, 'REPORT_RUN_JSON=');

  console.log(
    `[daily:pipeline] Rendered ${reportSummary.outputs.length} PDF(s) -> ${reportSummary.archiveDir}`
  );

  // 7. 通过本机 Hermes 微信通道发送摘要与 PDF 文件附件（失败时走企业微信兜底与 macOS 通知）
  let wechatStatus = 'skipped';
  if (!skipWechat && reportSummary.outputs.length > 0) {
    const stagePaths = reportSummary.outputs.map((o) => o.stagePath);
    try {
      const res = sendViaHermesWeixin(
        reportSummary.wechatTarget || 'weixin',
        reportSummary.digestText,
        stagePaths
      );
      if (res?.error) {
        throw new Error(String(res.error));
      }
      wechatStatus = 'sent_hermes_weixin';
      console.log('[daily:pipeline] Delivered via Hermes Weixin:', JSON.stringify(res));
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.warn('[daily:pipeline] Hermes Weixin delivery failed:', errMsg);
      if (reportSummary.wecomWebhookUrl) {
        try {
          await sendViaWecomWebhook(
            reportSummary.wecomWebhookUrl,
            reportSummary.digestText,
            reportSummary.outputs.map((o) => o.archivePath)
          );
          wechatStatus = 'sent_wecom_fallback';
          console.log('[daily:pipeline] Delivered via WeCom webhook fallback.');
        } catch (wErr) {
          wechatStatus = `failed:${errMsg}`;
          console.error('[daily:pipeline] WeCom fallback also failed:', wErr);
        }
      } else {
        wechatStatus = `failed:${errMsg}`;
      }
      if (wechatStatus.startsWith('failed:')) {
        notifyMac(
          '恺皓资本日报已生成（微信发送待续活）',
          `已归档 ${reportSummary.outputs.length} 份 PDF 到 iCloud。请在微信给机器人发任意消息刷新会话。`
        );
      }
    }
  }

  const finalResult = {
    effectiveDate,
    pushedCommit,
    archiveDir: reportSummary.archiveDir,
    pdfCount: reportSummary.outputs.length,
    files: reportSummary.outputs.map((o) => o.archivePath),
    wechatStatus,
    nineGrid: nineGridSummary,
  };
  console.log(`PIPELINE_RESULT_JSON=${JSON.stringify(finalResult)}`);
}

main().catch((err) => {
  console.error('[daily:pipeline] Error:', err);
  notifyMac('恺皓资本每日日报流水线异常', String(err?.message || err).slice(0, 120));
  process.exit(1);
});
