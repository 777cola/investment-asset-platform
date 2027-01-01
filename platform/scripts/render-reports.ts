import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { upgradeLegacyToV2 } from '../src/core/schema';
import { buildInvestorSlice } from '../src/core/vault';
import {
  buildDailyReportModel,
  buildWechatDailyDigestText,
  buildWeeklyReportModel,
  renderDailyReportHtml,
  renderWeeklyReportHtml,
  type DailyReportModel,
  type WeeklyReportModel,
} from '../src/core/reports';
import type { Lang } from '../src/i18n/dict';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');
const localDir = path.join(repoRoot, 'platform', '.local');
const localBackupPath = path.join(localDir, 'latest.backup.json');
const configPath = path.join(localDir, 'daily-report-config.json');
const defaultArchiveRoot =
  '/Users/qjh/Library/Mobile Documents/com~apple~CloudDocs/QI JUNHAO/投资/投资日报与周报';

const CHROME_CANDIDATES = [
  process.env.CHROME_BIN || '',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
];

interface DailyReportConfig {
  dailyInvestorIds: string[];
  includeFridayWeekly: boolean;
  sendTime: string;
  language: Lang;
  wechatTarget?: string;
  wecomWebhookUrl?: string;
  archiveRoot?: string;
}

function findChrome(): string {
  for (const p of CHROME_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('未找到 Google Chrome / Edge，无法静默渲染 PDF。');
}

function getArgValue(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && idx + 1 < process.argv.length) return process.argv[idx + 1];
  const prefix = `${flag}=`;
  const eq = process.argv.find((a) => a.startsWith(prefix));
  return eq ? eq.slice(prefix.length) : null;
}

function isFridayIso(dateStr: string): boolean {
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCDay() === 5;
}

function sanitizeFileSegment(raw: string): string {
  return raw.replace(/[/\\:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '') || 'report';
}

function renderHtmlToPdf(chromeBin: string, html: string, outPdfPath: string): void {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kh-pdf-'));
  const htmlPath = path.join(tmpDir, 'report.html');
  try {
    fs.writeFileSync(htmlPath, html, 'utf-8');
    fs.mkdirSync(path.dirname(outPdfPath), { recursive: true });
    execFileSync(
      chromeBin,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--no-pdf-header-footer',
        '--print-to-pdf-no-header',
        `--print-to-pdf=${outPdfPath}`,
        pathToFileURL(htmlPath).href,
      ],
      { stdio: 'pipe', timeout: 45_000 }
    );
    if (!fs.existsSync(outPdfPath)) {
      throw new Error(`PDF 未生成: ${outPdfPath}`);
    }
    const buf = fs.readFileSync(outPdfPath);
    if (buf.length < 2048 || buf.subarray(0, 4).toString('ascii') !== '%PDF') {
      throw new Error(`生成的 PDF 校验失败 (${buf.length} bytes): ${outPdfPath}`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function loadConfig(): DailyReportConfig {
  const fallback: DailyReportConfig = {
    dailyInvestorIds: ['007', '001', '002'],
    includeFridayWeekly: true,
    sendTime: '19:00',
    language: 'zh',
    wechatTarget: 'weixin',
    archiveRoot: defaultArchiveRoot,
  };
  if (!fs.existsSync(configPath)) return fallback;
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as Partial<DailyReportConfig>;
    return {
      ...fallback,
      ...parsed,
      dailyInvestorIds: Array.isArray(parsed.dailyInvestorIds)
        ? parsed.dailyInvestorIds.map(String)
        : fallback.dailyInvestorIds,
    };
  } catch {
    return fallback;
  }
}

function main() {
  if (!fs.existsSync(localBackupPath)) {
    throw new Error(`未找到本地数据源: ${localBackupPath}`);
  }
  const chromeBin = findChrome();
  const raw = JSON.parse(fs.readFileSync(localBackupPath, 'utf-8')) as Record<string, unknown>;
  const data = upgradeLegacyToV2(raw);
  const cfg = loadConfig();

  const asOfDate = getArgValue('--date') || data.snapshotDate || new Date().toISOString().slice(0, 10);
  const langArg = getArgValue('--lang');
  const lang: Lang =
    langArg === 'en' || langArg === 'zh-hant' || langArg === 'zh'
      ? langArg
      : cfg.language || data.settings.reportSubscriptions?.language || 'zh';

  const investorsArg = getArgValue('--investors');
  const selectedIds = investorsArg
    ? investorsArg
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : cfg.dailyInvestorIds.length > 0
      ? cfg.dailyInvestorIds
      : data.settings.reportSubscriptions?.dailyInvestorIds || ['007', '001'];

  const forceWeekly = process.argv.includes('--weekly');
  const noWeekly = process.argv.includes('--no-weekly');
  const shouldIncludeWeekly =
    !noWeekly && (forceWeekly || (cfg.includeFridayWeekly && isFridayIso(asOfDate)));

  const adminNote = getArgValue('--admin-note') || '';
  const archiveDir =
    getArgValue('--out-dir') || path.join(cfg.archiveRoot || defaultArchiveRoot, asOfDate);
  const stageDir = path.join(os.tmpdir(), 'kaihao-reports', asOfDate);
  fs.mkdirSync(archiveDir, { recursive: true });
  fs.mkdirSync(stageDir, { recursive: true });

  const dailyModels: DailyReportModel[] = [];
  const outputs: Array<{
    kind: 'daily' | 'weekly';
    id: string;
    label: string;
    archivePath: string;
    stagePath: string;
    sizeBytes: number;
  }> = [];

  for (const invId of selectedIds) {
    const inv = data.investors.find((i) => i.id === invId && !i.demo);
    if (!inv) {
      console.warn(`[reports:render] Investor #${invId} not found or is demo, skipping.`);
      continue;
    }
    const slice = buildInvestorSlice(data, inv);
    const model = buildDailyReportModel(slice, { lang, asOfDate });
    const html = renderDailyReportHtml(model);
    const baseName = `${asOfDate}_${sanitizeFileSegment(model.investorName)}_投资日报.pdf`;
    const archivePath = path.join(archiveDir, baseName);
    const stagePath = path.join(stageDir, baseName);

    renderHtmlToPdf(chromeBin, html, archivePath);
    fs.copyFileSync(archivePath, stagePath);
    const sizeBytes = fs.statSync(archivePath).size;

    dailyModels.push(model);
    outputs.push({
      kind: 'daily',
      id: inv.id,
      label: `${model.investorName} 投资日报`,
      archivePath,
      stagePath,
      sizeBytes,
    });
    console.log(`[reports:render] Daily PDF -> ${archivePath} (${(sizeBytes / 1024).toFixed(1)} KB)`);
  }

  let weeklyModel: WeeklyReportModel | null = null;
  if (shouldIncludeWeekly) {
    weeklyModel = buildWeeklyReportModel(data, { lang, asOfDate, adminNote });
    const html = renderWeeklyReportHtml(weeklyModel);
    const baseName = `${asOfDate}_管理人投资周报.pdf`;
    const archivePath = path.join(archiveDir, baseName);
    const stagePath = path.join(stageDir, baseName);

    renderHtmlToPdf(chromeBin, html, archivePath);
    fs.copyFileSync(archivePath, stagePath);
    const sizeBytes = fs.statSync(archivePath).size;

    outputs.push({
      kind: 'weekly',
      id: 'admin-weekly',
      label: '管理人投资周报',
      archivePath,
      stagePath,
      sizeBytes,
    });
    console.log(`[reports:render] Weekly PDF -> ${archivePath} (${(sizeBytes / 1024).toFixed(1)} KB)`);
  }

  const digestText = buildWechatDailyDigestText(dailyModels, weeklyModel);
  const summary = {
    asOfDate,
    lang,
    archiveDir,
    stageDir,
    wechatTarget: cfg.wechatTarget || 'weixin',
    wecomWebhookUrl: cfg.wecomWebhookUrl || '',
    digestText,
    outputs,
  };

  fs.writeFileSync(path.join(stageDir, 'report-run-summary.json'), JSON.stringify(summary, null, 2));
  console.log(`REPORT_RUN_JSON=${JSON.stringify(summary)}`);
}

main();
