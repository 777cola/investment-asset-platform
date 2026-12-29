import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');
const localBackupPath = path.join(repoRoot, 'platform', '.local', 'latest.backup.json');
const legacyLatestPath = path.join(repoRoot, 'data', 'latest.json');
const latestPath = fs.existsSync(legacyLatestPath) ? legacyLatestPath : localBackupPath;
const investDir = '/Users/qjh/Library/Mobile Documents/com~apple~CloudDocs/QI JUNHAO/投资';

const FILES = [
  path.join(investDir, '中信期货 大宗商品AI更新.xlsx'),
  path.join(investDir, '中泰期货 宽基AI更新.xlsx'),
];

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

/**
 * 合并解析中信期货大宗商品全部 3 个阶段：
 * - 阶段一（50万）：2026-03-10 – 2026-03-27
 * - 阶段二（150万）：2026-03-30 – 2026-10-28
 * - 阶段三（50万）：2026-11-09 – 2026-12-25（含 Sheet1 11/09–11/10 与 阶段三 11/11–12/25）
 * 复用原有产品 ID `NEW-1776613360355`，保证既有投资者持仓与利润提取记录无缝衔接。
 */
function parseCiticMerged(filePath) {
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

  // 先读 Sheet1 的每日估值（覆盖 2026-11-09、2026-11-10 等衔接日）及阶段三出入金详细备注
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
        // 阶段一首日建仓本金按当日起始权益入账，确保阶段一首日单位净值 = 1.0000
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
    product: {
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
      ...(notionalNavHistory.length > 0 ? { notionalNavHistory } : {}),
    },
    benchKey: 'citicCompositeData',
    bench,
  };
}

function parseZhongtai(filePath) {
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
  const valueHistory = [...vhMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, value]) => ({ date, value }));
  return {
    product: {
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
    benchKey: 'zhongtaiCompositeData',
    bench,
  };
}

const data = JSON.parse(fs.readFileSync(latestPath, 'utf-8'));
const citic = parseCiticMerged(FILES[0]);
const zt = parseZhongtai(FILES[1]);

// 移除此前拆分的重复中信商品产品 P-CITIC-COMMODITY，统一合并至原 NEW-1776613360355
data.products = data.products.filter((p) => p.id !== 'P-CITIC-COMMODITY');

for (const item of [citic, zt]) {
  const idx = data.products.findIndex((p) => p.id === item.product.id);
  if (idx >= 0) data.products[idx] = item.product;
  else data.products.unshift(item.product);
  data[item.benchKey] = item.bench;
}

const allLatest = [
  data.snapshotDate,
  citic.product.valueHistory.at(-1)?.date,
  zt.product.valueHistory.at(-1)?.date,
].filter(Boolean).sort();
data.snapshotDate = allLatest.at(-1);

fs.writeFileSync(latestPath, JSON.stringify(data, null, 2));
console.log('Merged & synced futures products into data/latest.json:');
console.log(
  ` - ${citic.product.platform} · ${citic.product.name} (${citic.product.id}): ${citic.product.phases.length} phases, ${citic.product.transactions.length} tx, ${citic.product.valueHistory.length} daily pts (${citic.product.valueHistory[0].date}..${citic.product.valueHistory.at(-1).date}), bench=${citic.bench.length}, latest ¥${citic.product.valueHistory.at(-1).value}`
);
console.log(
  ` - ${zt.product.platform} · ${zt.product.name} (${zt.product.id}): ${zt.product.phases.length} phases, ${zt.product.transactions.length} tx, ${zt.product.valueHistory.length} daily pts (${zt.product.valueHistory[0].date}..${zt.product.valueHistory.at(-1).date}), bench=${zt.bench.length}, latest ¥${zt.product.valueHistory.at(-1).value}`
);
console.log(` - snapshotDate -> ${data.snapshotDate}`);
