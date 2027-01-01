import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import { resolveNineGridPython, runNineGridSync } from './sync-nine-grid.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');
const localBackupPath = path.join(repoRoot, 'platform', '.local', 'latest.backup.json');
const legacyLatestPath = path.join(repoRoot, 'data', 'latest.json');
const latestPath = fs.existsSync(localBackupPath) ? localBackupPath : legacyLatestPath;
const benchScriptPath = path.join(__dirname, 'sync-futures-benchmarks.py');
const investDir = process.env.KAIHAO_INVEST_DIR || '/Users/qjh/Library/Mobile Documents/com~apple~CloudDocs/QI JUNHAO/投资';

const FILES = {
  citic: path.join(investDir, '中信期货 大宗商品AI更新.xlsx'),
  zhongtai: path.join(investDir, '中泰期货 宽基AI更新.xlsx'),
};

const FUTURES_MULTIPLIERS = {
  IM: 200,
  IF: 300,
  IC: 200,
  IH: 300,
  AU: 1000,
  AG: 15,
  MO: 100,
};

function resolveMonitorRoot() {
  for (const name of ['期货监控报告', '期货监控日报', '期货监控中心报告']) {
    const candidate = path.join(investDir, name);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
      return candidate;
    }
  }
  return null;
}

function resolveDailyReportDir(rootDir, candidates) {
  if (!rootDir) return null;
  for (const name of candidates) {
    const p = path.join(rootDir, name);
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) return p;
  }
  return null;
}

function parseNumericCell(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const s = String(val ?? '').replace(/[,\s¥￥%]/g, '').trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function listDailyReportFiles(dirPath) {
  if (!dirPath || !fs.existsSync(dirPath)) return [];
  const entries = fs.readdirSync(dirPath);
  const out = [];
  for (const file of entries) {
    if (!file.endsWith('.xlsx') || file.startsWith('~$')) continue;
    const m = file.match(/^(\d{4}-\d{2}-\d{2})/);
    if (!m) continue;
    out.push({ date: m[1], file, fullPath: path.join(dirPath, file) });
  }
  out.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}

/**
 * 解析中国期货市场监控中心（CFMMC）单日结算日报 xlsx：
 * - 提取 交易日期、客户权益、当日存取合计、出入金摘要
 * - 可选解析「持仓明细」按期货合约乘数计算名义本金敞口（用于中泰去杠杆名义净值连乘）
 */
function parseCfmmcDailyReport(filePath, expectedDate, withPositions = false) {
  ensureIcloudDownloaded(filePath);
  const wb = XLSX.readFile(filePath, { cellDates: true });
  const summarySheet = wb.Sheets['客户交易结算日报'] || wb.Sheets[wb.SheetNames[0]];
  if (!summarySheet) {
    throw new Error(`结算日报缺少主表: ${path.basename(filePath)}`);
  }

  const rows = XLSX.utils.sheet_to_json(summarySheet, { header: 1, raw: true, defval: null });
  let tradeDate = null;
  let equity = null;
  let cashFlow = 0;
  let hasCashFlow = false;
  let marginUsed = 0;
  const flowNotes = [];
  let inFlowSection = false;

  for (const row of rows) {
    if (!Array.isArray(row)) continue;
    const firstText = String(row[0] ?? '').trim();
    if (firstText.includes('出入金明细')) {
      inFlowSection = true;
      continue;
    }
    if (inFlowSection) {
      if (firstText === '合计' || !firstText) {
        if (firstText === '合计') inFlowSection = false;
      } else if (/^\d{4}-\d{2}-\d{2}/.test(firstText)) {
        const nonEmpty = row.map((x) => String(x ?? '').trim()).filter(Boolean);
        const note = nonEmpty.at(-1);
        if (note && note !== '出入金') flowNotes.push(note);
      }
    }

    for (let c = 0; c < row.length; c++) {
      const label = String(row[c] ?? '').trim();
      if (!label) continue;
      if (
        label === '交易日期' ||
        label === '客户权益' ||
        label === '当日存取合计' ||
        label === '保证金占用'
      ) {
        let nextVal = null;
        for (let j = c + 1; j < row.length; j++) {
          if (row[j] !== null && String(row[j]).trim() !== '') {
            nextVal = row[j];
            break;
          }
        }
        if (label === '交易日期' && !tradeDate) {
          tradeDate = parseDate(nextVal);
        } else if (label === '客户权益' && equity === null) {
          equity = parseNumericCell(nextVal);
        } else if (label === '当日存取合计' && !hasCashFlow) {
          const parsed = parseNumericCell(nextVal);
          if (parsed !== null) {
            cashFlow = parsed;
            hasCashFlow = true;
          }
        } else if (label === '保证金占用') {
          const parsed = parseNumericCell(nextVal);
          if (parsed !== null) marginUsed = parsed;
        }
      }
    }
  }

  if (expectedDate && tradeDate && tradeDate !== expectedDate) {
    throw new Error(
      `结算日报内交易日期 (${tradeDate}) 与文件名日期 (${expectedDate}) 不一致: ${path.basename(filePath)}`
    );
  }
  if (equity === null || !Number.isFinite(equity)) {
    throw new Error(`结算日报缺少有效客户权益: ${path.basename(filePath)}`);
  }

  let notionalExposure = 0;
  if (withPositions) {
    const posSheet = wb.Sheets['持仓明细'];
    if (posSheet) {
      const posRows = XLSX.utils.sheet_to_json(posSheet, { header: 1, raw: true, defval: null });
      let headerIdx = -1;
      let colBuy = -1;
      let colSell = -1;
      let colSettle = -1;
      for (let i = 0; i < posRows.length; i++) {
        const r = posRows[i];
        if (!Array.isArray(r)) continue;
        const c0 = String(r[0] ?? '').trim();
        if (c0 === '合约') {
          headerIdx = i;
          const headers = r.map((x) => String(x ?? '').trim());
          colBuy = headers.indexOf('买持仓');
          colSell = headers.indexOf('卖持仓');
          colSettle = headers.indexOf('今结算价');
          continue;
        }
        if (headerIdx >= 0 && i > headerIdx) {
          if (!c0 || c0 === '合计') break;
          const prefix = c0.replace(/[^A-Za-z]/g, '').toUpperCase();
          const mult = FUTURES_MULTIPLIERS[prefix] || 0;
          if (mult > 0 && colBuy >= 0 && colSell >= 0 && colSettle >= 0) {
            const buy = parseNumericCell(r[colBuy]) ?? 0;
            const sell = parseNumericCell(r[colSell]) ?? 0;
            const settle = parseNumericCell(r[colSettle]) ?? 0;
            notionalExposure += (buy - sell) * settle * mult;
          }
        }
      }
    }
  }

  return {
    date: tradeDate || expectedDate,
    equity: Number(equity.toFixed(2)),
    cashFlow: Number(cashFlow.toFixed(2)),
    marginUsed: Number(marginUsed.toFixed(2)),
    notionalExposure: Number(notionalExposure.toFixed(2)),
    flowNote: flowNotes.join('；'),
  };
}

function runFuturesBenchmarksSync({ dryRun, source, ztMaxDate, citicMaxDate }) {
  const pyBin = resolveNineGridPython();
  const args = [benchScriptPath, '--source', source];
  if (dryRun) args.push('--dry-run');
  if (ztMaxDate) args.push('--zt-max-date', ztMaxDate);
  if (citicMaxDate) args.push('--citic-max-date', citicMaxDate);

  const cleanEnv = { ...process.env };
  delete cleanEnv.PYTHONPATH;
  cleanEnv.TQDM_DISABLE = '1';
  cleanEnv.PYTHONUNBUFFERED = '1';
  cleanEnv.PYTHONIOENCODING = 'utf-8';

  const stdout = execFileSync(pyBin, args, {
    cwd: repoRoot,
    encoding: 'utf-8',
    timeout: 90_000,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: cleanEnv,
  });
  if (stdout) process.stdout.write(stdout);
  const line = stdout
    .split(/\r?\n/)
    .reverse()
    .find((l) => l.startsWith('FUTURES_BENCH_SUMMARY_JSON='));
  return line ? JSON.parse(line.slice('FUTURES_BENCH_SUMMARY_JSON='.length)) : { ok: true };
}

function ensureIcloudDownloaded(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Excel 文件不存在: ${filePath}`);
  }
  const st = fs.statSync(filePath);
  if (st.blocks > 0) return;
  console.log(`[sync:futures] iCloud placeholder detected, triggering brctl download: ${path.basename(filePath)}`);
  try {
    execFileSync('brctl', ['download', filePath], { stdio: 'ignore' });
  } catch {
    // ignore if brctl unavailable
  }
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    const cur = fs.statSync(filePath);
    if (cur.blocks > 0) return;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
  }
  throw new Error(`iCloud 文件未能落地，请先在访达中下载: ${filePath}`);
}

function parseDate(val) {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const d = new Date(val.getTime() + 12 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  }
  const s = String(val ?? '').trim();
  const cn = s.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
  if (cn) return `${cn[1]}-${cn[2].padStart(2, '0')}-${cn[3].padStart(2, '0')}`;
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  return null;
}

function parseNoteCashFlow(noteStr) {
  const s = String(noteStr ?? '').trim();
  if (!s) return null;
  const m = s.match(/(入金|取出)\s*([+-]?\s*[\d,]+(?:\.\d+)?)/);
  if (!m) return null;
  const rawNum = parseFloat(m[2].replace(/[,\s+]/g, ''));
  if (!Number.isFinite(rawNum) || rawNum === 0) return null;
  const isWithdrawal = m[1] === '取出' || rawNum < 0;
  return {
    type: isWithdrawal ? 'withdrawal' : 'deposit',
    amount: Number(Math.abs(rawNum).toFixed(2)),
    note: s,
  };
}

function parseCiticMerged(filePath) {
  ensureIcloudDownloaded(filePath);
  const wb = XLSX.readFile(filePath, { cellDates: true });
  const vhMap = new Map();
  const txByDateNote = new Map();
  const chainedBench = [];
  let benchMultiplier = 1.0;

  const phaseSheets = [
    { sheetName: '阶段一（50万）', isFirst: true },
    { sheetName: '阶段二（150万）', isFirst: false },
    { sheetName: '阶段三（50万）', isFirst: false },
  ];

  const p3NoteByDate = new Map();
  if (wb.Sheets['Sheet1']) {
    const s1 = XLSX.utils.sheet_to_json(wb.Sheets['Sheet1'], { header: 1, raw: true, defval: null });
    let mode = '';
    for (const row of s1) {
      const c0 = String(row[0] ?? '').trim();
      if (c0 === '出入金') { mode = 'tx'; continue; }
      if (c0 === '净值更新') { mode = 'vh'; continue; }
      if (c0 === '投资总额' || c0 === '最新净值' || c0.startsWith('平均') || c0 === '每周变动情况' || c0 === '日期') continue;
      const dt = parseDate(row[0]);
      const num = Number(row[1]);
      if (!dt || !Number.isFinite(num) || row[1] === null || row[1] === '') continue;
      if (mode === 'tx') {
        const note = String(row[3] ?? '').trim();
        if (note) p3NoteByDate.set(dt, note);
      } else if (mode === 'vh') {
        vhMap.set(dt, Number(num.toFixed(2)));
      }
    }
  }

  for (const { sheetName, isFirst } of phaseSheets) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
    let lastSheetBench = 1.0;

    for (let i = 2; i < rows.length; i++) {
      const dt = parseDate(rows[i]?.[0]);
      const eq = Number(rows[i]?.[1]);
      const b = Number(rows[i]?.[4] ?? rows[i]?.[3]);
      const note = rows[i]?.[5] ? String(rows[i][5]).trim() : '';
      if (!dt || !Number.isFinite(eq)) continue;

      vhMap.set(dt, Number(eq.toFixed(2)));

      if (Number.isFinite(b) && b > 0) {
        lastSheetBench = b;
        chainedBench.push({
          date: dt,
          value: Number((benchMultiplier * b).toFixed(6)),
        });
      }

      if (isFirst && i === 2) {
        txByDateNote.set(`${dt}:init`, {
          id: `TX-CITIC-${dt}-INIT`,
          date: dt,
          type: 'deposit',
          amount: Number(eq.toFixed(2)),
          note: note ? `阶段一期初本金（${note}）` : '阶段一期初本金',
        });
      } else {
        const parsedCf = parseNoteCashFlow(note);
        if (parsedCf) {
          txByDateNote.set(`${dt}:${parsedCf.type}:${parsedCf.amount}`, {
            id: `TX-CITIC-${dt}-${txByDateNote.size + 1}`,
            date: dt,
            type: parsedCf.type,
            amount: parsedCf.amount,
            note: p3NoteByDate.get(dt) || parsedCf.note,
          });
        }
      }
    }

    benchMultiplier *= lastSheetBench;
  }

  const valueHistory = [...vhMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, value]) => ({ date, value }));
  const transactions = [...txByDateNote.values()].sort((a, b) => a.date.localeCompare(b.date));

  const benchByDate = new Map();
  for (const pt of chainedBench) benchByDate.set(pt.date, pt.value);
  const bench = [...benchByDate.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, value]) => ({ date, value }));

  return {
    productId: 'NEW-1776613360355',
    defaultProduct: {
      id: 'NEW-1776613360355',
      name: '大宗商品期货',
      code: 'CITIC-COMM',
      platform: '中信期货',
      category: 'futures',
      notes: '中信期货大宗商品（三阶段完整序列：阶段一50万 / 阶段二150万 / 阶段三50万保本五五分成；基准：10%中证1000 + 10%沪金 + 80%中证商品期货指数）',
      createdAt: valueHistory[0]?.date || '2026-03-10',
      demo: false,
      excludeFromRiskTotal: false,
      benchmarkId: 'citicComposite',
      status: 'active',
      closedAt: null,
      transition: null,
      phases: [
        {
          id: 'phase3',
          label: '阶段三（50万 · 11月起保本分成）',
          labelHant: '階段三（50萬 · 11月起保本分成）',
          labelEn: 'Phase 3 (¥500K · From Nov)',
          startDate: '2026-11-09',
        },
        {
          id: 'phase2',
          label: '阶段二（150万 · 3/30–10/28）',
          labelHant: '階段二（150萬 · 3/30–10/28）',
          labelEn: 'Phase 2 (¥1.5M · Mar 30–Oct 28)',
          startDate: '2026-03-30',
          endDate: '2026-10-28',
        },
        {
          id: 'phase1',
          label: '阶段一（50万 · 3/10–3/27）',
          labelHant: '階段一（50萬 · 3/10–3/27）',
          labelEn: 'Phase 1 (¥500K · Mar 10–Mar 27)',
          startDate: '2026-03-10',
          endDate: '2026-03-27',
        },
      ],
      transactions,
      valueHistory,
    },
    transactions,
    valueHistory,
    notionalNavHistory: [],
    benchLegacyKey: 'citicCompositeData',
    benchV2Key: 'citicComposite',
    bench,
  };
}

function parseZhongtai(filePath) {
  ensureIcloudDownloaded(filePath);
  const wb = XLSX.readFile(filePath, { cellDates: true });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets['Sheet1'], { header: 1, raw: true, defval: null });
  const transactions = [];
  const vhMap = new Map();
  let mode = '';
  for (const row of rows) {
    const c0 = String(row[0] ?? '').trim();
    if (c0 === '出入金') mode = 'tx';
    else if (c0 === '净值更新') mode = 'vh';
    else if (c0 === '投资总额') mode = 'summary';
    else if (c0 !== '日期' && c0 !== '每周变动情况' && !c0.startsWith('第二阶段') && !c0.startsWith('平均') && c0 !== '最新净值') {
      const dt = parseDate(row[0]);
      const num = Number(row[1]);
      if (dt && Number.isFinite(num) && row[1] !== null && row[1] !== '') {
        if (mode === 'tx') {
          transactions.push({
            id: `TX-ZT-${dt}-${transactions.length + 1}`,
            date: dt,
            type: num >= 0 ? 'deposit' : 'withdrawal',
            amount: Number(Math.abs(num).toFixed(2)),
            note: String(row[3] ?? '').trim(),
          });
        } else if (mode === 'vh') {
          vhMap.set(dt, Number(num.toFixed(2)));
        }
      }
    }
    const g0 = String(row[6] ?? '').trim();
    if (g0 && g0 !== '净值更新' && g0 !== '每周变动情况') {
      const dtG = parseDate(row[6]);
      const numH = Number(row[7]);
      if (dtG && Number.isFinite(numH) && row[7] !== null && row[7] !== '') {
        vhMap.set(dtG, Number(numH.toFixed(2)));
      }
    }
  }
  const bench = [];
  const notionalNavHistory = [];
  const idxSheet = wb.Sheets['指数对比'];
  if (idxSheet) {
    const idxRows = XLSX.utils.sheet_to_json(idxSheet, { header: 1, raw: true, defval: null });
    for (let i = 2; i < idxRows.length; i++) {
      const dt = parseDate(idxRows[i]?.[0]);
      const eq = Number(idxRows[i]?.[1]);
      const notionalNav = Number(idxRows[i]?.[5]);
      const b = Number(idxRows[i]?.[7] ?? idxRows[i]?.[6]);
      if (dt && Number.isFinite(eq) && eq > 0 && !vhMap.has(dt)) {
        vhMap.set(dt, Number(eq.toFixed(2)));
      }
      if (dt && Number.isFinite(notionalNav) && notionalNav > 0) {
        notionalNavHistory.push({ date: dt, value: Number(notionalNav.toFixed(6)) });
      }
      if (dt && Number.isFinite(b) && b > 0) {
        bench.push({ date: dt, value: Number(b.toFixed(6)) });
      }
    }
  }
  const valueHistory = [...vhMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, value]) => ({ date, value }));
  return {
    productId: 'P-ZHONGTAI-INDEX',
    defaultProduct: {
      id: 'P-ZHONGTAI-INDEX',
      name: '宽基期货',
      code: 'ZT-INDEX',
      platform: '中泰期货',
      category: 'futures',
      notes: '中泰期货宽基策略（9月18日起第二阶段主做中证1000 + 沪金，对比基准：70%中证1000 + 30%沪金；承接原招商银行基金清盘转出 ¥42.10 万及东方财富股票减仓转出 ¥36.00 万，合计承接旧策略转投 ¥78.10 万）',
      createdAt: transactions[0]?.date || valueHistory[0]?.date || '2026-07-09',
      demo: false,
      excludeFromRiskTotal: false,
      benchmarkId: 'zhongtaiComposite',
      status: 'active',
      closedAt: null,
      transition: null,
      phases: [
        {
          id: 'phase2',
          label: '第二阶段 (9月18日起·中证1000+沪金)',
          labelHant: '第二階段 (9月18日起·中證1000+滬金)',
          labelEn: 'Phase 2 (From Sep 18 · CSI1000+Gold)',
          startDate: '2026-09-18',
        },
        {
          id: 'phase1',
          label: '第一阶段 (7月9日–9月17日)',
          labelHant: '第一階段 (7月9日–9月17日)',
          labelEn: 'Phase 1 (Jul 9 – Sep 17)',
          startDate: '2026-07-09',
          endDate: '2026-09-17',
        },
      ],
      transactions,
      valueHistory,
      ...(notionalNavHistory.length > 0 ? { notionalNavHistory } : {}),
    },
    transactions,
    valueHistory,
    notionalNavHistory,
    benchLegacyKey: 'zhongtaiCompositeData',
    benchV2Key: 'zhongtaiComposite',
    bench,
  };
}

/**
 * 增量无损合并：保留已有产品的阶段条款、手工补款估值（如中信 12/25 +30,000 保本补款）、备注与状态，
 * 仅追加晚于既有最新日期的新交易日估值、新出入金流水、名义去杠杆序列及基准指数点位。
 */
function mergeIncremental(existing, parsed) {
  if (!existing) {
    return {
      product: parsed.defaultProduct,
      addedValueDays: parsed.valueHistory.length,
      addedTxCount: parsed.transactions.length,
      latestDate: parsed.valueHistory.at(-1)?.date || null,
      latestValue: parsed.valueHistory.at(-1)?.value ?? null,
    };
  }

  const existingVh = Array.isArray(existing.valueHistory) ? [...existing.valueHistory] : [];
  const existingVhDates = new Set(existingVh.map((pt) => pt.date));
  const maxExistingDate = existingVh.reduce((max, pt) => (pt.date > max ? pt.date : max), '');

  let addedValueDays = 0;
  for (const pt of parsed.valueHistory) {
    // 已清盘产品：结清日之后的空户尘埃余额（如 10.58）不入账本，避免现值非零
    if (existing.status === 'closed' && existing.closedAt && pt.date > existing.closedAt) continue;
    if (pt.date > maxExistingDate && !existingVhDates.has(pt.date)) {
      existingVh.push(pt);
      existingVhDates.add(pt.date);
      addedValueDays++;
    }
  }
  existingVh.sort((a, b) => a.date.localeCompare(b.date));

  const existingTx = Array.isArray(existing.transactions) ? [...existing.transactions] : [];
  const txKeys = new Set(existingTx.map((t) => `${t.date}:${t.type}:${Number(t.amount).toFixed(2)}`));
  let addedTxCount = 0;
  for (const tx of parsed.transactions) {
    if (existing.status === 'closed' && existing.closedAt && tx.date > existing.closedAt) continue;
    const key = `${tx.date}:${tx.type}:${Number(tx.amount).toFixed(2)}`;
    if (tx.date > maxExistingDate && !txKeys.has(key)) {
      existingTx.push(tx);
      txKeys.add(key);
      addedTxCount++;
    }
  }
  existingTx.sort((a, b) => a.date.localeCompare(b.date));

  let mergedNotional = Array.isArray(existing.notionalNavHistory)
    ? [...existing.notionalNavHistory]
    : [];
  if (parsed.notionalNavHistory.length > 0) {
    const existingNotionalDates = new Set(mergedNotional.map((pt) => pt.date));
    for (const pt of parsed.notionalNavHistory) {
      if (!existingNotionalDates.has(pt.date)) {
        mergedNotional.push(pt);
        existingNotionalDates.add(pt.date);
      }
    }
    mergedNotional.sort((a, b) => a.date.localeCompare(b.date));
  }

  const mergedProduct = {
    ...existing,
    transactions: existingTx,
    valueHistory: existingVh,
    ...(mergedNotional.length > 0 ? { notionalNavHistory: mergedNotional } : {}),
  };

  return {
    product: mergedProduct,
    addedValueDays,
    addedTxCount,
    latestDate: existingVh.at(-1)?.date || null,
    latestValue: existingVh.at(-1)?.value ?? null,
  };
}

function mergeBenchmarkSeries(existingSeries, parsedSeries) {
  const map = new Map();
  for (const pt of Array.isArray(existingSeries) ? existingSeries : []) {
    if (pt?.date) map.set(pt.date, pt.value);
  }
  let added = 0;
  for (const pt of parsedSeries) {
    if (!map.has(pt.date)) {
      map.set(pt.date, pt.value);
      added++;
    }
  }
  return {
    series: [...map.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, value]) => ({ date, value })),
    added,
  };
}

function getArgValue(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && idx + 1 < process.argv.length) return process.argv[idx + 1];
  const prefix = `${flag}=`;
  const eq = process.argv.find((a) => a.startsWith(prefix));
  return eq ? eq.slice(prefix.length) : null;
}

function main() {
  if (!fs.existsSync(latestPath)) {
    throw new Error(`未找到本地主账本文件: ${latestPath}`);
  }
  const dryRun = process.argv.includes('--dry-run');
  const skipNineGrid = process.argv.includes('--skip-nine-grid');
  const skipBenchmarks = process.argv.includes('--skip-benchmarks');
  const dateArg = getArgValue('--date');
  const data = JSON.parse(fs.readFileSync(latestPath, 'utf-8'));
  const prevSnapshotDate = data.snapshotDate || '';
  const warnings = [];

  data.products = (data.products || []).filter((p) => p.id !== 'P-CITIC-COMMODITY');

  const results = {};

  // 1. 先尝试从旧汇总台账补齐基础结构（仅在产品缺失或汇总表有更新时增量合入）
  for (const [key, parser] of [
    ['citic', parseCiticMerged],
    ['zhongtai', parseZhongtai],
  ]) {
    if (!fs.existsSync(FILES[key])) continue;
    const parsed = parser(FILES[key]);
    const idx = data.products.findIndex((p) => p.id === parsed.productId);
    const existing = idx >= 0 ? data.products[idx] : null;
    const merged = mergeIncremental(existing, parsed);
    if (idx >= 0) data.products[idx] = merged.product;
    else data.products.unshift(merged.product);

    if (data.benchmarks && typeof data.benchmarks === 'object') {
      const bm = mergeBenchmarkSeries(data.benchmarks[parsed.benchV2Key], parsed.bench);
      data.benchmarks[parsed.benchV2Key] = bm.series;
    } else {
      const bm = mergeBenchmarkSeries(data[parsed.benchLegacyKey], parsed.bench);
      data[parsed.benchLegacyKey] = bm.series;
    }

    results[parsed.productId] = {
      name: `${merged.product.platform} · ${merged.product.name}`,
      addedValueDays: merged.addedValueDays,
      addedTxCount: merged.addedTxCount,
      latestDate: merged.latestDate,
      latestValue: merged.latestValue,
      excelLatestDate: parsed.valueHistory.at(-1)?.date || null,
      reportLatestDate: null,
    };
  }

  // 2. 主数据源：直接从「期货监控报告 / 中信期货 日报 & 中泰期货 日报」读取 CFMMC 官方结算日报
  const monitorRoot = resolveMonitorRoot();
  const dailyDirs = {
    'NEW-1776613360355': {
      dir: resolveDailyReportDir(monitorRoot, ['中信期货 日报', '中信期货日报']),
      withPositions: false,
      txPrefix: 'TX-CITIC-CFMMC',
      label: '中信期货',
    },
    'P-ZHONGTAI-INDEX': {
      dir: resolveDailyReportDir(monitorRoot, ['中泰期货 日报', '中泰期货日报']),
      withPositions: true,
      txPrefix: 'TX-ZT-CFMMC',
      label: '中泰期货',
    },
  };

  for (const [productId, cfg] of Object.entries(dailyDirs)) {
    const prod = data.products.find((p) => p.id === productId);
    if (!prod || !cfg.dir) continue;
    const files = listDailyReportFiles(cfg.dir);
    if (files.length === 0) continue;

    const reportLatestDate = files.at(-1).date;
    if (!results[productId]) {
      results[productId] = {
        name: `${prod.platform} · ${prod.name}`,
        addedValueDays: 0,
        addedTxCount: 0,
        latestDate: prod.valueHistory?.at(-1)?.date || null,
        latestValue: prod.valueHistory?.at(-1)?.value ?? null,
        excelLatestDate: reportLatestDate,
        reportLatestDate,
      };
    } else {
      results[productId].reportLatestDate = reportLatestDate;
      if (!results[productId].excelLatestDate || reportLatestDate > results[productId].excelLatestDate) {
        results[productId].excelLatestDate = reportLatestDate;
      }
    }

    const vh = Array.isArray(prod.valueHistory) ? [...prod.valueHistory] : [];
    vh.sort((a, b) => a.date.localeCompare(b.date));
    const maxExistingDate = vh.at(-1)?.date || '';
    const lastLedgerVal = vh.at(-1)?.value ?? 0;

    const todoFiles = files.filter((f) => f.date > maxExistingDate);
    if (todoFiles.length === 0) continue;

    // 已清盘转入现金备用金的期货账户（如中信期货 12/28 结清转出至银行现金备用金）：
    // 若后续日报仍为空户尘埃余额（权益 < ¥1,000 且无新入金），静默跳过不追加 0/10.58 噪音；
    // 一旦检测到新阶段重新入金（入金 >= ¥1,000 或权益 >= ¥1,000），立即发出告警提示开启新阶段。
    if (prod.status === 'closed') {
      let reactivatedReport = null;
      for (const item of todoFiles) {
        const rep = parseCfmmcDailyReport(item.fullPath, item.date, false);
        if (rep.equity >= 1_000 || rep.cashFlow >= 1_000) {
          reactivatedReport = rep;
          break;
        }
      }
      if (reactivatedReport) {
        const msg = `${cfg.label}（当前已清盘归档）于 ${reactivatedReport.date} 检测到新资金入场（权益 ¥${reactivatedReport.equity.toFixed(2)}，存取 ${reactivatedReport.cashFlow.toFixed(2)}），请确认是否启用新阶段并恢复为 active 状态`;
        warnings.push(msg);
        console.warn(`[sync:futures] [WARN] ${msg}`);
      } else {
        console.log(
          `[sync:futures] ${cfg.label} 已清盘转出，跳过 ${todoFiles.length} 份空户日报（最新 ${todoFiles.at(-1).date}）`
        );
      }
      continue;
    }

    // 读取前一交易日结算日报，精确校准杠杆基数（中泰）与账外补款差额（中信）
    const prevReportFile = [...files].reverse().find((f) => f.date <= maxExistingDate);
    const prevReport = prevReportFile
      ? parseCfmmcDailyReport(prevReportFile.fullPath, prevReportFile.date, cfg.withPositions)
      : null;

    let prevEq = prevReport?.equity ?? lastLedgerVal;
    let prevLev =
      cfg.withPositions && prevReport && prevReport.equity > 0
        ? Math.abs(prevReport.notionalExposure) / prevReport.equity
        : 0;

    const notionalArr = Array.isArray(prod.notionalNavHistory) ? [...prod.notionalNavHistory] : [];
    notionalArr.sort((a, b) => a.date.localeCompare(b.date));
    let prevNotionalNav = notionalArr.at(-1)?.value ?? null;

    const existingTx = Array.isArray(prod.transactions) ? [...prod.transactions] : [];
    const txKeys = new Set(existingTx.map((t) => `${t.date}:${t.type}:${Number(t.amount).toFixed(2)}`));
    const offAccountOffset =
      productId === 'NEW-1776613360355' && prevReport
        ? Number((lastLedgerVal - prevReport.equity).toFixed(2))
        : 0;

    let addedDays = 0;
    let addedTx = 0;
    let pendingOutflow = null;

    for (const item of todoFiles) {
      const rep = parseCfmmcDailyReport(item.fullPath, item.date, cfg.withPositions);

      // 中信大额清户级银期转出保护：若账户含账外保本补款且发生清户转出（余款 < ¥1,000），
      // 暂缓自动把估值打到 ¥10.58，避免凭空蒸发保本本金或造出假亏损，等待确认资金去向。
      if (
        productId === 'NEW-1776613360355' &&
        ((rep.cashFlow < -100_000 && rep.equity < 1_000) ||
          (Math.abs(offAccountOffset) > 1_000 && rep.equity < 1_000))
      ) {
        const msg = `中信期货 ${rep.date} 结算日报检测到银期大额转出 ${rep.cashFlow.toFixed(2)}（账户结余 ¥${rep.equity.toFixed(2)}），因账本含账外保本补款 ¥${offAccountOffset.toFixed(2)}，已保留原估值 ¥${lastLedgerVal.toFixed(2)} 待确认资金去向`;
        warnings.push(msg);
        console.warn(`[sync:futures] [WARN] ${msg}`);
        pendingOutflow = {
          date: rep.date,
          cashFlow: rep.cashFlow,
          rawAccountEquity: rep.equity,
          offAccountOffset,
          note: rep.flowNote,
        };
        break;
      }

      const recordedEquity =
        productId === 'NEW-1776613360355' && Math.abs(offAccountOffset) > 0.01
          ? Number((rep.equity + offAccountOffset).toFixed(2))
          : rep.equity;

      vh.push({ date: rep.date, value: recordedEquity });
      addedDays++;

      if (Math.abs(rep.cashFlow) >= 0.01) {
        const type = rep.cashFlow > 0 ? 'deposit' : 'withdrawal';
        const amount = Number(Math.abs(rep.cashFlow).toFixed(2));
        const key = `${rep.date}:${type}:${amount.toFixed(2)}`;
        if (!txKeys.has(key)) {
          existingTx.push({
            id: `${cfg.txPrefix}-${rep.date}-${existingTx.length + 1}`,
            date: rep.date,
            type,
            amount,
            note: rep.flowNote || (type === 'deposit' ? '银期转入' : '银期转出'),
          });
          txKeys.add(key);
          addedTx++;
        }
      }

      if (cfg.withPositions && prevNotionalNav !== null && prevEq > 0) {
        const rr = (rep.equity - rep.cashFlow) / prevEq - 1;
        const nextNotional = prevLev > 0 ? prevNotionalNav * (1 + rr / prevLev) : prevNotionalNav;
        notionalArr.push({ date: rep.date, value: Number(nextNotional.toFixed(6)) });
        prevNotionalNav = nextNotional;
        prevLev = rep.equity > 0 ? Math.abs(rep.notionalExposure) / rep.equity : 0;
      }

      prevEq = rep.equity;
    }

    if (addedDays > 0 || addedTx > 0) {
      vh.sort((a, b) => a.date.localeCompare(b.date));
      existingTx.sort((a, b) => a.date.localeCompare(b.date));
      prod.valueHistory = vh;
      prod.transactions = existingTx;
      if (notionalArr.length > 0) {
        notionalArr.sort((a, b) => a.date.localeCompare(b.date));
        prod.notionalNavHistory = notionalArr;
      }
      results[productId].addedValueDays += addedDays;
      results[productId].addedTxCount += addedTx;
      results[productId].latestDate = vh.at(-1)?.date || null;
      results[productId].latestValue = vh.at(-1)?.value ?? null;
    }
    if (pendingOutflow) {
      results[productId].pendingOutflow = pendingOutflow;
    }
  }

  const candidateDates = [
    prevSnapshotDate,
    results['NEW-1776613360355']?.latestDate,
    results['P-ZHONGTAI-INDEX']?.latestDate,
  ]
    .filter(Boolean)
    .sort();
  data.snapshotDate = candidateDates.at(-1) || prevSnapshotDate;

  // 银行现金备用金日期同步：若全盘基准日推进且备用金处于活跃留存态，平值延展最新日期点位，保持展示口径一致
  let cashExtended = false;
  if (data.snapshotDate) {
    for (const p of data.products || []) {
      if ((p.category === 'cash' || p.excludeFromRiskTotal) && p.status === 'active' && !p.demo) {
        const vh = Array.isArray(p.valueHistory) ? [...p.valueHistory] : [];
        vh.sort((a, b) => a.date.localeCompare(b.date));
        const lastPt = vh.at(-1);
        if (lastPt && data.snapshotDate > lastPt.date) {
          vh.push({ date: data.snapshotDate, value: lastPt.value });
          p.valueHistory = vh;
          cashExtended = true;
        }
      }
    }
  }

  if (data.snapshotDate && data.snapshotDate !== prevSnapshotDate && Array.isArray(data.investors)) {
    for (const inv of data.investors) {
      if (inv && !inv.demo && (!inv.lastReview || data.snapshotDate > inv.lastReview)) {
        inv.lastReview = data.snapshotDate;
      }
    }
  }

  const totalAddedDays =
    (results['NEW-1776613360355']?.addedValueDays || 0) +
    (results['P-ZHONGTAI-INDEX']?.addedValueDays || 0);

  if (!dryRun && (totalAddedDays > 0 || cashExtended || data.snapshotDate !== prevSnapshotDate)) {
    fs.writeFileSync(latestPath, JSON.stringify(data, null, 2), 'utf-8');
  }

  // 3. 同步更新期货综合基准指数（中泰 70/30、中信 10/10/80）
  let futuresBenchmarks = { ok: true, skipped: true };
  if (!skipBenchmarks) {
    try {
      futuresBenchmarks = runFuturesBenchmarksSync({
        dryRun,
        source: latestPath,
        ztMaxDate: results['P-ZHONGTAI-INDEX']?.latestDate || '',
        citicMaxDate: results['NEW-1776613360355']?.reportLatestDate || results['NEW-1776613360355']?.latestDate || '',
      });
    } catch (err) {
      const stderr = err?.stderr ? String(err.stderr).trim() : '';
      const errMsg = stderr || (err instanceof Error ? err.message : String(err));
      console.warn(`[sync:futures] [WARN] 期货综合基准同步失败（保留原有基准，不影响账户净值）: ${errMsg}`);
      futuresBenchmarks = { ok: false, skipped: false, error: errMsg };
    }
  }

  // 4. 同步更新九宫格演示组合（NINE-01 ~ NINE-09），单源失败自动回滚不中断期货实盘同步
  let nineGrid = { ok: true, skipped: true };
  if (!skipNineGrid) {
    try {
      nineGrid = runNineGridSync({
        dryRun,
        date: dateArg,
        source: latestPath,
        echoOutput: true,
      });
    } catch (err) {
      const stderr = err?.stderr ? String(err.stderr).trim() : '';
      const errMsg = stderr || (err instanceof Error ? err.message : String(err));
      console.warn(
        `[sync:futures] [WARN] 九宫格同步失败（原有九宫格历史数据保持不变，不影响期货实盘更新）: ${errMsg}`
      );
      nineGrid = { ok: false, skipped: false, error: errMsg };
    }
  }

  const finalSnapshotDate =
    [data.snapshotDate, nineGrid?.globalSnapshotDate].filter(Boolean).sort().at(-1) ||
    data.snapshotDate;

  const summary = {
    sourceFile: latestPath,
    monitorRoot,
    dryRun,
    prevSnapshotDate,
    newSnapshotDate: finalSnapshotDate,
    totalAddedDays,
    excelMaxDate: [
      results['NEW-1776613360355']?.excelLatestDate,
      results['P-ZHONGTAI-INDEX']?.excelLatestDate,
    ]
      .filter(Boolean)
      .sort()
      .at(-1) || null,
    products: results,
    futuresBenchmarks,
    nineGrid,
    warnings,
  };

  console.log('[sync:futures] Completed:', JSON.stringify(summary, null, 2));
  console.log(`SYNC_SUMMARY_JSON=${JSON.stringify(summary)}`);
}

main();
