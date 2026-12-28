import type { BenchmarkId, NavPoint, ProductV2 } from './schema';

export interface ParsedFuturesWorkbook {
  product: ProductV2;
  /** 若合并替代旧重复 ID，可在前端同步清理 */
  removeProductIds?: string[];
  benchmarkKey: 'citicComposite' | 'zhongtaiComposite' | null;
  benchmarkSeries: NavPoint[];
  latestDate: string;
}

function parseFlexibleDate(val: unknown): string | null {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const shifted = new Date(val.getTime() + 12 * 3600 * 1000);
    return shifted.toISOString().slice(0, 10);
  }
  const s = String(val ?? '').trim();
  if (!s) return null;
  const cn = s.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
  if (cn) {
    return `${cn[1]}-${cn[2].padStart(2, '0')}-${cn[3].padStart(2, '0')}`;
  }
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  return null;
}

function parseNoteCashFlow(noteStr: unknown) {
  const s = String(noteStr ?? '').trim();
  if (!s) return null;
  const m = s.match(/(入金|取出)\s*([+-]?\s*[\d,]+(?:\.\d+)?)/);
  if (!m) return null;
  const rawNum = parseFloat(m[2].replace(/[,\s+]/g, ''));
  if (!Number.isFinite(rawNum) || rawNum === 0) return null;
  const isWithdrawal = m[1] === '取出' || rawNum < 0;
  return {
    type: (isWithdrawal ? 'withdrawal' : 'deposit') as 'deposit' | 'withdrawal',
    amount: Number(Math.abs(rawNum).toFixed(2)),
    note: s,
  };
}

/**
 * 解析「中信期货 大宗商品AI更新.xlsx」（合并三阶段至 NEW-1776613360355）
 * 或「中泰期货 宽基AI更新.xlsx」（双阶段至 P-ZHONGTAI-INDEX）
 */
export async function parseFuturesAiExcel(
  arrayBuffer: ArrayBuffer,
  fileName = ''
): Promise<ParsedFuturesWorkbook> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(arrayBuffer, { type: 'array', cellDates: true });
  const sheet1 = wb.Sheets['Sheet1'] || wb.Sheets[wb.SheetNames[0]];
  if (!sheet1) throw new Error('工作簿中缺少 Sheet1');

  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet1, {
    header: 1,
    raw: true,
    defval: null,
  });
  const titleCell = String(rows[0]?.[0] ?? '').trim();
  const hint = `${titleCell} ${fileName}`;

  const isZhongtai = hint.includes('中泰') || hint.includes('宽基');
  const isCitic = hint.includes('中信') || hint.includes('大宗');

  if (!isZhongtai && !isCitic) {
    throw new Error(`无法识别该期货更新表格类型（标题：${titleCell || fileName}）`);
  }

  if (isCitic) {
    const vhMap = new Map<string, number>();
    const txByKey = new Map<string, ProductV2['transactions'][number]>();
    const p3NoteByDate = new Map<string, string>();

    let mode: '' | 'tx' | 'vh' = '';
    for (const row of rows) {
      const c0 = String(row[0] ?? '').trim();
      if (c0 === '出入金') {
        mode = 'tx';
        continue;
      }
      if (c0 === '净值更新') {
        mode = 'vh';
        continue;
      }
      if (
        c0 === '投资总额' ||
        c0 === '最新净值' ||
        c0.startsWith('平均') ||
        c0 === '每周变动情况' ||
        c0 === '日期'
      ) {
        continue;
      }
      const dt = parseFlexibleDate(row[0]);
      const num = Number(row[1]);
      if (!dt || !Number.isFinite(num) || row[1] === null || row[1] === '') continue;

      if (mode === 'tx') {
        const note = String(row[3] ?? '').trim();
        if (note) p3NoteByDate.set(dt, note);
      } else if (mode === 'vh') {
        vhMap.set(dt, Number(num.toFixed(2)));
      }
    }

    const chainedBench = new Map<string, number>();
    let benchMultiplier = 1.0;

    const phaseSheets = [
      { sheetName: '阶段一（50万）', isFirst: true },
      { sheetName: '阶段二（150万）', isFirst: false },
      { sheetName: '阶段三（50万）', isFirst: false },
    ];

    for (const { sheetName, isFirst } of phaseSheets) {
      const ws = wb.Sheets[sheetName];
      if (!ws) continue;
      const pRows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
        header: 1,
        raw: true,
        defval: null,
      });
      let lastSheetBench = 1.0;

      for (let i = 2; i < pRows.length; i++) {
        const dt = parseFlexibleDate(pRows[i]?.[0]);
        const eq = Number(pRows[i]?.[1]);
        const b = Number(pRows[i]?.[4] ?? pRows[i]?.[3]);
        const note = pRows[i]?.[5] ? String(pRows[i][5]).trim() : '';
        if (!dt || !Number.isFinite(eq)) continue;

        vhMap.set(dt, Number(eq.toFixed(2)));

        if (Number.isFinite(b) && b > 0) {
          lastSheetBench = b;
          chainedBench.set(dt, Number((benchMultiplier * b).toFixed(6)));
        }

        if (isFirst && i === 2) {
          txByKey.set(`${dt}:init`, {
            id: `TX-CITIC-${dt}-INIT`,
            date: dt,
            type: 'deposit',
            amount: Number(eq.toFixed(2)),
            note: note ? `阶段一期初本金（${note}）` : '阶段一期初本金',
          });
        } else {
          const cf = parseNoteCashFlow(note);
          if (cf) {
            txByKey.set(`${dt}:${cf.type}:${cf.amount}`, {
              id: `TX-CITIC-${dt}-${txByKey.size + 1}`,
              date: dt,
              type: cf.type,
              amount: cf.amount,
              note: p3NoteByDate.get(dt) || cf.note,
            });
          }
        }
      }

      benchMultiplier *= lastSheetBench;
    }

    const valueHistory = Array.from(vhMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, value]) => ({ date, value }));
    const transactions = Array.from(txByKey.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    const benchmarkSeries: NavPoint[] = Array.from(chainedBench.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, value]) => ({ date, value }));
    const latestDate = valueHistory.at(-1)?.date || transactions.at(-1)?.date || '';

    const product: ProductV2 = {
      id: 'NEW-1776613360355',
      name: '大宗商品期货',
      code: 'CITIC-COMM',
      platform: '中信期货',
      category: 'futures',
      notes:
        '中信期货大宗商品（三阶段完整序列：阶段一50万 / 阶段二150万 / 阶段三50万保本五五分成；基准：10%中证1000 + 10%沪金 + 80%中证商品期货指数）',
      createdAt: valueHistory[0]?.date || '2026-03-10',
      demo: false,
      excludeFromRiskTotal: false,
      benchmarkId: (benchmarkSeries.length > 0 ? 'citicComposite' : 'cta') as BenchmarkId,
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
    };

    return {
      product,
      removeProductIds: ['P-CITIC-COMMODITY'],
      benchmarkKey: benchmarkSeries.length > 0 ? 'citicComposite' : null,
      benchmarkSeries,
      latestDate,
    };
  }

  // 中泰期货 宽基
  const transactions: ProductV2['transactions'] = [];
  const vhMap = new Map<string, number>();
  let mode: '' | 'tx' | 'vh' | 'summary' = '';

  for (const row of rows) {
    const c0 = String(row[0] ?? '').trim();
    if (c0 === '出入金') {
      mode = 'tx';
    } else if (c0 === '净值更新') {
      mode = 'vh';
    } else if (c0 === '投资总额') {
      mode = 'summary';
    } else if (
      c0 !== '日期' &&
      c0 !== '每周变动情况' &&
      !c0.startsWith('第二阶段') &&
      !c0.startsWith('平均') &&
      c0 !== '最新净值'
    ) {
      const dt = parseFlexibleDate(row[0]);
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
      const dtG = parseFlexibleDate(row[6]);
      const numH = Number(row[7]);
      if (dtG && Number.isFinite(numH) && row[7] !== null && row[7] !== '') {
        vhMap.set(dtG, Number(numH.toFixed(2)));
      }
    }
  }

  const benchmarkSeries: NavPoint[] = [];
  const notionalNavHistory: NavPoint[] = [];
  const idxSheet = wb.Sheets['指数对比'];
  if (idxSheet) {
    const idxRows = XLSX.utils.sheet_to_json<unknown[]>(idxSheet, {
      header: 1,
      raw: true,
      defval: null,
    });
    for (let i = 2; i < idxRows.length; i++) {
      const dt = parseFlexibleDate(idxRows[i]?.[0]);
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
        benchmarkSeries.push({ date: dt, value: Number(b.toFixed(6)) });
      }
    }
  }

  const valueHistory = Array.from(vhMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, value]) => ({ date, value }));
  const latestDate = valueHistory.at(-1)?.date || transactions.at(-1)?.date || '';

  const product: ProductV2 = {
    id: 'P-ZHONGTAI-INDEX',
    name: '宽基期货',
    code: 'ZT-INDEX',
    platform: '中泰期货',
    category: 'futures',
    notes:
      '中泰期货宽基策略（9月18日起第二阶段主做中证1000 + 沪金，对比基准：70%中证1000 + 30%沪金；承接原招商银行基金清盘转出 ¥42.10 万及东方财富股票减仓转出 ¥36.00 万，合计承接旧策略转投 ¥78.10 万）',
    createdAt: transactions[0]?.date || valueHistory[0]?.date || latestDate,
    demo: false,
    excludeFromRiskTotal: false,
    benchmarkId: (benchmarkSeries.length > 0 ? 'zhongtaiComposite' : 'csi1000') as BenchmarkId,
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
  };

  return {
    product,
    benchmarkKey: benchmarkSeries.length > 0 ? 'zhongtaiComposite' : null,
    benchmarkSeries,
    latestDate,
  };
}
