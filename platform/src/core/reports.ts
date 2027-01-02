import {
  buildInvestorPortfolioCurve,
  computeInvestorAnalytics,
  computePlatformSummary,
  computeProductAnalytics,
  computeProductStageBreakdown,
  fmtCurrency,
  fmtCurrencyCompact,
  fmtCurrencyExact,
  fmtNav,
  fmtPct,
  fmtSignedPct,
  type ProductAnalytics,
} from './finance';
import {
  isCountedInterestRecord,
  resolveInvestorRole,
  type BenchmarkSeries,
  type InvestorRole,
  type InvestorSliceV2,
  type NavPoint,
  type PlatformDataV2,
  type ProductV2,
} from './schema';
import type { Lang } from '../i18n/dict';
import {
  localizeCommonNote,
  localizeInvestorName,
  localizePlatformName,
  localizeProductName,
  tr,
} from '../i18n/localize';

export interface DailyReportStrategyRow {
  productId: string;
  name: string;
  platform: string;
  status: ProductV2['status'];
  latestDate: string;
  latestValue: number;
  dailyPnl: number;
  dailyReturn: number;
  dailyCashFlow: number;
  unitNav: number;
  phaseReturn: number;
  isFlatDay: boolean;
  isNotional: boolean;
  eventTag: string;
}

export interface ReportChartSeriesPoint {
  date: string;
  primary: number;
  benchmark: number | null;
}

export interface DailyReportModel {
  kind: 'daily';
  lang: Lang;
  asOfDate: string;
  generatedAt: string;
  portalUrl: string;
  investorId: string;
  investorName: string;
  investorRole: InvestorRole;
  isPrincipalProtected: boolean;
  isDemo: boolean;
  fixedRate: number | null;
  protocolBadge: string;
  // Fixed-protected metrics
  netPrincipal: number;
  dailyAccruedInterest: number;
  cumulativeAccruedInterest: number;
  paidInterest: number;
  unpaidInterest: number;
  protectedTotalEquity: number;
  recentInterests: Array<{ date: string; platform: string; amount: number; note: string }>;
  // Risk / aggregate metrics
  totalMarketValue: number;
  dailyRealPnl: number;
  dailyReturnPct: number;
  wtdReturnPct: number | null;
  mtdReturnPct: number | null;
  cumulativeReturnPct: number;
  benchmarkAlphaPct: number | null;
  benchmarkName: string | null;
  strategies: DailyReportStrategyRow[];
  chartTitle: string;
  chartPrimaryLabel: string;
  chartBenchmarkLabel: string | null;
  chartPoints: ReportChartSeriesPoint[];
  summaryLines: string[];
}

export interface WeeklyReportStrategyRow {
  productId: string;
  name: string;
  platform: string;
  status: ProductV2['status'];
  latestDate: string;
  latestValue: number;
  weeklyPnl: number;
  weeklyReturn: number;
  weeklyBenchmarkReturn: number | null;
  weeklyAlpha: number | null;
  benchmarkLabel: string | null;
  currentPhaseReturn: number;
  currentPhaseMaxDrawdown: number;
  notionalNavLatest: number | null;
}

export interface WeeklyLiabilityRow {
  investorId: string;
  name: string;
  fixedRate: number | null;
  principal: number;
  weeklyInterestCost: number;
  accruedInterest: number;
  paidInterest: number;
  unpaidInterest: number;
}

export interface WeeklyDailyPnlBar {
  date: string;
  pnl: number;
  returnPct: number;
}

export interface WeeklyEventRow {
  date: string;
  category: string;
  subject: string;
  amount: number;
  note: string;
}

export interface WeeklyReportModel {
  kind: 'weekly';
  lang: Lang;
  asOfDate: string;
  weekStart: string;
  weekEnd: string;
  generatedAt: string;
  portalUrl: string;
  adminNote: string;
  totalAum: number;
  totalRiskValue: number;
  cashReserveValue: number;
  weeklyRealPnl: number;
  weeklyReturnPct: number;
  protectedLiabilityTotal: number;
  liabilityCoverageRatio: number | null;
  weeklyFixedInterestBurn: number;
  totalExtractedProfit: number;
  retainedSurplus: number;
  citicWatch: {
    active: boolean;
    latestValue: number;
    dividendLine: number;
    alertLine: number;
    gapToDividend: number;
    bufferAboveAlert: number;
  } | null;
  strategies: WeeklyReportStrategyRow[];
  liabilities: WeeklyLiabilityRow[];
  chartTitle: string;
  chartPrimaryLabel: string;
  chartBenchmarkLabel: string | null;
  chartPoints: ReportChartSeriesPoint[];
  dailyBars: WeeklyDailyPnlBar[];
  weeklyEvents: WeeklyEventRow[];
  summaryLines: string[];
}

/* ── 日期与基准辅助 ── */

function escHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBeijingTimestamp(date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return `${m.year}-${m.month}-${m.day} ${m.hour}:${m.minute}`;
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

function isoWeekBounds(dateStr: string): { monday: string; friday: string } {
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return { monday: dateStr, friday: dateStr };
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const dow = dt.getUTCDay() || 7; // 1=Mon .. 7=Sun
  const mon = new Date(dt.getTime() - (dow - 1) * 86_400_000);
  const fri = new Date(mon.getTime() + 4 * 86_400_000);
  return {
    monday: mon.toISOString().slice(0, 10),
    friday: fri.toISOString().slice(0, 10),
  };
}

function monthStartIso(dateStr: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr.slice(0, 7)}-01` : dateStr;
}

function alignPointAtOrBefore(series: NavPoint[], date: string): number | null {
  if (!series.length) return null;
  let last: number | null = null;
  for (const pt of series) {
    if (pt.date <= date) last = pt.value;
    else break;
  }
  return last;
}

function resolveBenchmarkSeries(
  product: ProductV2,
  benchmarks: BenchmarkSeries,
  allProducts: ProductV2[],
  lang: Lang
): { label: string; series: NavPoint[] } | null {
  if (product.benchmarkId === 'citicComposite' && benchmarks.citicComposite.length > 0) {
    return {
      label: tr(lang, '商品综合基准', '商品綜合基準', 'Commodity Blend'),
      series: benchmarks.citicComposite,
    };
  }
  if (product.benchmarkId === 'zhongtaiComposite' && benchmarks.zhongtaiComposite.length > 0) {
    return {
      label: tr(lang, '宽基综合基准', '寬基綜合基準', 'Equity+Gold Blend'),
      series: benchmarks.zhongtaiComposite,
    };
  }
  if (product.benchmarkId === 'csi1000' && benchmarks.csi1000.length > 0) {
    return {
      label: tr(lang, '中证 1000', '中證 1000', 'CSI 1000'),
      series: benchmarks.csi1000,
    };
  }
  if (product.benchmarkId === 'cta' && benchmarks.cta.length > 0) {
    return {
      label: tr(lang, '南华商品指数', '南華商品指數', 'NHCI CTA'),
      series: benchmarks.cta,
    };
  }
  if (product.benchmarkId === 'hs300' || product.demo) {
    const nine01 = allProducts.find((p) => p.id === 'NINE-01');
    if (nine01 && nine01.valueHistory.length > 0) {
      return {
        label: tr(lang, '沪深 300', '滬深 300', 'CSI 300'),
        series: nine01.valueHistory,
      };
    }
  }
  if (benchmarks.csi1000.length > 0) {
    return {
      label: tr(lang, '中证 1000', '中證 1000', 'CSI 1000'),
      series: benchmarks.csi1000,
    };
  }
  return null;
}

function cashFlowOnDate(product: ProductV2, date: string): number {
  let net = 0;
  for (const tx of product.transactions) {
    if (tx.date === date) {
      net += tx.type === 'deposit' ? tx.amount : -tx.amount;
    }
  }
  return net;
}

function cashFlowInRange(product: ProductV2, startInclusive: string, endInclusive: string): number {
  let net = 0;
  for (const tx of product.transactions) {
    if (tx.date >= startInclusive && tx.date <= endInclusive) {
      net += tx.type === 'deposit' ? tx.amount : -tx.amount;
    }
  }
  return net;
}

interface ProductDeltaStats {
  latestDate: string;
  latestValue: number;
  dailyPnl: number;
  dailyReturn: number;
  dailyCashFlow: number;
  wtdReturn: number | null;
  mtdReturn: number | null;
  isFlatDay: boolean;
}

function computeProductDeltaStats(
  product: ProductV2,
  pa: ProductAnalytics,
  asOfDate: string
): ProductDeltaStats {
  const series = pa.navSeries.filter((pt) => pt.date <= asOfDate);
  if (series.length === 0) {
    return {
      latestDate: asOfDate,
      latestValue: pa.latestValue,
      dailyPnl: 0,
      dailyReturn: 0,
      dailyCashFlow: 0,
      wtdReturn: null,
      mtdReturn: null,
      isFlatDay: true,
    };
  }
  const last = series[series.length - 1];
  const prev = series.length >= 2 ? series[series.length - 2] : null;
  const cfToday = cashFlowOnDate(product, last.date);
  const dailyPnl = prev ? last.value - prev.value - cfToday : 0;
  const dailyReturn = prev && prev.unitNav > 0 ? last.unitNav / prev.unitNav - 1 : 0;
  const isFlatDay = Boolean(prev && Math.abs(dailyPnl) < 0.01 && Math.abs(cfToday) < 0.01);

  const { monday } = isoWeekBounds(last.date);
  let weekBase = series[0];
  for (const pt of series) {
    if (pt.date < monday) weekBase = pt;
    else break;
  }
  const wtdReturn =
    weekBase && weekBase.date < last.date && weekBase.unitNav > 0
      ? last.unitNav / weekBase.unitNav - 1
      : null;

  const mStart = monthStartIso(last.date);
  let monthBase = series[0];
  for (const pt of series) {
    if (pt.date < mStart) monthBase = pt;
    else break;
  }
  const mtdReturn =
    monthBase && monthBase.date < last.date && monthBase.unitNav > 0
      ? last.unitNav / monthBase.unitNav - 1
      : null;

  return {
    latestDate: last.date,
    latestValue: last.value,
    dailyPnl,
    dailyReturn,
    dailyCashFlow: cfToday,
    wtdReturn,
    mtdReturn,
    isFlatDay,
  };
}

function buildNormalizedComparisonSeries(
  primaryPoints: Array<{ date: string; nav: number }>,
  benchmarkSeries: NavPoint[] | null,
  maxPoints = 30
): ReportChartSeriesPoint[] {
  const sliced = primaryPoints.slice(-maxPoints);
  if (sliced.length < 2) return [];
  const p0 = sliced[0].nav;
  if (!(p0 > 0)) return [];

  const b0 = benchmarkSeries ? alignPointAtOrBefore(benchmarkSeries, sliced[0].date) : null;
  return sliced.map((pt) => {
    const bVal = benchmarkSeries && b0 && b0 > 0 ? alignPointAtOrBefore(benchmarkSeries, pt.date) : null;
    return {
      date: pt.date,
      primary: pt.nav / p0,
      benchmark: bVal !== null && b0 && b0 > 0 ? bVal / b0 : null,
    };
  });
}

function buildAggregateRiskDailySeries(
  products: ProductV2[],
  paMap: Map<string, ProductAnalytics>,
  asOfDate: string
): Array<{ date: string; totalValue: number; dailyPnl: number; dailyReturn: number; nav: number }> {
  const active = products.filter(
    (p) => !p.demo && !p.excludeFromRiskTotal && p.status !== 'closed'
  );
  const dateSet = new Set<string>();
  for (const p of active) {
    for (const pt of p.valueHistory) {
      if (pt.date <= asOfDate) dateSet.add(pt.date);
    }
  }
  const dates = Array.from(dateSet).sort();
  if (dates.length === 0) return [];

  const lastValMap = new Map<string, number>();
  const out: Array<{
    date: string;
    totalValue: number;
    dailyPnl: number;
    dailyReturn: number;
    nav: number;
  }> = [];
  let nav = 1.0;

  for (let i = 0; i < dates.length; i++) {
    const dt = dates[i];
    let prevTotal = 0;
    let currTotal = 0;
    let cfDay = 0;

    for (const p of active) {
      const prevV = lastValMap.get(p.id) ?? 0;
      prevTotal += prevV;
      const pa = paMap.get(p.id);
      const exact = pa?.navSeries.find((pt) => pt.date === dt);
      const currV = exact ? exact.value : prevV;
      currTotal += currV;
      if (exact) {
        lastValMap.set(p.id, currV);
        cfDay += cashFlowOnDate(p, dt);
      }
    }

    const dailyPnl = i === 0 ? 0 : currTotal - prevTotal - cfDay;
    const denom = prevTotal + Math.max(0, cfDay);
    const dailyReturn = i === 0 || denom <= 0 ? 0 : dailyPnl / denom;
    if (i > 0) nav = nav * (1 + dailyReturn);

    out.push({
      date: dt,
      totalValue: currTotal,
      dailyPnl,
      dailyReturn,
      nav,
    });
  }
  return out;
}

/* ── 1. 构建投资日报模型 ── */

export function buildDailyReportModel(
  slice: InvestorSliceV2,
  options: { lang?: Lang; asOfDate?: string; portalUrl?: string } = {}
): DailyReportModel {
  const lang: Lang = options.lang ?? 'zh';
  const asOfDate =
    options.asOfDate ||
    (slice.investor.demo ? slice.investor.lastReview || slice.snapshotDate : slice.snapshotDate) ||
    new Date().toISOString().slice(0, 10);
  const portalUrl = options.portalUrl || 'https://investment.qijunhao.xyz/app.html';
  const generatedAt = formatBeijingTimestamp();

  const { investor, products, interestRecords, profitRecords, benchmarks } = slice;
  const role = resolveInvestorRole(investor);
  const investorName = localizeInvestorName(investor.name, lang);
  const analytics = computeInvestorAnalytics(
    investor,
    products,
    interestRecords,
    profitRecords,
    asOfDate
  );

  const paMap = new Map<string, ProductAnalytics>();
  for (const p of products) {
    paMap.set(p.id, computeProductAnalytics(p, profitRecords));
  }

  const fixedRate = investor.fixedRate ?? null;
  const isProtected = analytics.isPrincipalProtected;
  const protocolBadge = isProtected
    ? tr(
        lang,
        `本金保障 · 年化 ${fixedRate ? fmtPct(fixedRate) : '固定'}`,
        `本金保障 · 年化 ${fixedRate ? fmtPct(fixedRate) : '固定'}`,
        `Principal Protected · ${fixedRate ? fmtPct(fixedRate) : 'Fixed'} p.a.`
      )
    : role === 'aggregate'
      ? tr(lang, '全盘总览视角', '全盤總覽視角', 'Master Portfolio View')
      : role === 'demo'
        ? tr(lang, '九宫格模拟组合', '九宮格模擬組合', '9-Box Sample Portfolio')
        : tr(lang, '自营净值视角', '自營淨值視角', 'Self-Managed NAV View');

  // 逐策略构造明细行
  const relevantProducts = products.filter((p) => {
    if (investor.demo) return p.demo;
    return !p.demo && p.status !== 'closed';
  });

  const strategies: DailyReportStrategyRow[] = relevantProducts
    .map((p) => {
      const pa = paMap.get(p.id)!;
      const delta = computeProductDeltaStats(p, pa, asOfDate);
      const name = localizeProductName(p.name, lang);
      const platform = localizePlatformName(p.platform, lang);

      let eventTag = tr(lang, '运行中', '運行中', 'Active');
      if (p.category === 'cash' || p.excludeFromRiskTotal) {
        eventTag = tr(lang, '现金备用', '現金備用', 'Cash Reserve');
      } else if (p.status === 'winding_down') {
        eventTag = tr(lang, '尾仓待清', '尾倉待清', 'Winding Down');
      } else if (delta.dailyCashFlow < -1) {
        eventTag = tr(
          lang,
          `当日出金 ${fmtCurrencyCompact(delta.dailyCashFlow, 'zh')}`,
          `當日出金 ${fmtCurrencyCompact(delta.dailyCashFlow, 'zh-hant')}`,
          `Outflow ${fmtCurrencyCompact(delta.dailyCashFlow, 'en')}`
        );
      } else if (delta.dailyCashFlow > 1) {
        eventTag = tr(
          lang,
          `当日入金 +${fmtCurrencyCompact(delta.dailyCashFlow, 'zh')}`,
          `當日入金 +${fmtCurrencyCompact(delta.dailyCashFlow, 'zh-hant')}`,
          `Inflow +${fmtCurrencyCompact(delta.dailyCashFlow, 'en')}`
        );
      } else if (delta.isFlatDay) {
        eventTag = tr(lang, '持平 / 空仓', '持平 / 空倉', 'Flat / Unallocated');
      }

      return {
        productId: p.id,
        name,
        platform,
        status: p.status,
        latestDate: delta.latestDate,
        latestValue: delta.latestValue,
        dailyPnl: delta.dailyPnl,
        dailyReturn: delta.dailyReturn,
        dailyCashFlow: delta.dailyCashFlow,
        unitNav: pa.currentPhaseUnitNav || pa.displayUnitNav,
        phaseReturn: pa.currentPhase ? pa.currentPhaseReturn : pa.displayReturn,
        isFlatDay: delta.isFlatDay,
        isNotional: pa.currentPhaseDrawdownIsNotional,
        eventTag,
      };
    })
    .sort((a, b) => b.latestValue - a.latestValue);

  // 保本固定收益投资人：当日按 ACT/365 应计日息 + 最近派息
  const dailyAccruedInterest =
    isProtected && fixedRate && analytics.netInvested > 0
      ? (analytics.netInvested * fixedRate) / 365
      : 0;

  const recentInterests = [...interestRecords]
    .filter((r) => r.investorId === investor.id && isCountedInterestRecord(r))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 4)
    .map((r) => ({
      date: r.date,
      platform: localizePlatformName(r.platform, lang),
      amount: r.amount,
      note: localizeCommonNote(r.note, lang),
    }));

  // 自营 / 总览 / 演示组合曲线与日/周/月指标
  let totalMarketValue = analytics.totalMarketValue;
  let dailyRealPnl = 0;
  let dailyReturnPct = 0;
  let wtdReturnPct: number | null = null;
  let mtdReturnPct: number | null = null;
  let cumulativeReturnPct = analytics.returnRate;
  let benchmarkAlphaPct: number | null = null;
  let benchmarkName: string | null = null;
  let chartTitle = tr(lang, '近 30 个交易日净值走势', '近 30 個交易日淨值走勢', 'Last 30 Trading Days NAV');
  let chartPrimaryLabel = investorName;
  let chartBenchmarkLabel: string | null = null;
  let chartPoints: ReportChartSeriesPoint[] = [];

  if (investor.demo) {
    const curve = buildInvestorPortfolioCurve(investor, products, profitRecords);
    const filtered = curve.filter((pt) => pt.date <= asOfDate);
    if (filtered.length >= 2) {
      const last = filtered[filtered.length - 1];
      const prev = filtered[filtered.length - 2];
      dailyRealPnl = last.value - prev.value;
      dailyReturnPct = prev.value > 0 ? last.value / prev.value - 1 : 0;

      const { monday } = isoWeekBounds(last.date);
      let wBase = filtered[0];
      for (const pt of filtered) {
        if (pt.date < monday) wBase = pt;
        else break;
      }
      wtdReturnPct = wBase.date < last.date && wBase.value > 0 ? last.value / wBase.value - 1 : null;

      const mStart = monthStartIso(last.date);
      let mBase = filtered[0];
      for (const pt of filtered) {
        if (pt.date < mStart) mBase = pt;
        else break;
      }
      mtdReturnPct = mBase.date < last.date && mBase.value > 0 ? last.value / mBase.value - 1 : null;

      const hs300 = products.find((p) => p.id === 'NINE-01')?.valueHistory ?? null;
      chartBenchmarkLabel = tr(lang, '沪深 300', '滬深 300', 'CSI 300');
      benchmarkName = chartBenchmarkLabel;
      chartPoints = buildNormalizedComparisonSeries(
        filtered.map((pt) => ({ date: pt.date, nav: pt.value })),
        hs300,
        30
      );
      if (chartPoints.length >= 2) {
        const endPt = chartPoints[chartPoints.length - 1];
        if (endPt.benchmark !== null) {
          benchmarkAlphaPct = endPt.primary - endPt.benchmark;
        }
      }
    }
  } else if (!isProtected) {
    // 非保本视角：按可见风险产品构造真实每日剔除出入金收益序列
    const aggSeries = buildAggregateRiskDailySeries(products, paMap, asOfDate);
    const activeRiskProducts = products.filter(
      (p) => !p.demo && !p.excludeFromRiskTotal && p.status !== 'closed'
    );
    const totalRiskNow = activeRiskProducts.reduce(
      (s, p) => s + (paMap.get(p.id)?.latestValue ?? 0),
      0
    );
    const cashReserveNow = products
      .filter((p) => !p.demo && (p.excludeFromRiskTotal || p.category === 'cash') && p.status !== 'closed')
      .reduce((s, p) => s + (paMap.get(p.id)?.latestValue ?? 0), 0);
    if (role === 'aggregate' && totalRiskNow + cashReserveNow > 0) {
      totalMarketValue = totalRiskNow + cashReserveNow;
    }

    if (aggSeries.length >= 2) {
      const last = aggSeries[aggSeries.length - 1];
      const prev = aggSeries[aggSeries.length - 2];
      // 若投资人持仓比例小于全盘，按估值比例缩放当日绝对盈亏
      const scale =
        role === 'aggregate' || last.totalValue <= 0
          ? 1
          : Math.min(1, totalMarketValue / last.totalValue);
      dailyRealPnl = last.dailyPnl * scale;
      dailyReturnPct = last.dailyReturn;

      const { monday } = isoWeekBounds(last.date);
      let wBase = aggSeries[0];
      for (const pt of aggSeries) {
        if (pt.date < monday) wBase = pt;
        else break;
      }
      wtdReturnPct = wBase.date < last.date && wBase.nav > 0 ? last.nav / wBase.nav - 1 : null;

      const mStart = monthStartIso(last.date);
      let mBase = aggSeries[0];
      for (const pt of aggSeries) {
        if (pt.date < mStart) mBase = pt;
        else break;
      }
      mtdReturnPct = mBase.date < last.date && mBase.nav > 0 ? last.nav / mBase.nav - 1 : null;

      // 主图表展示主力在途策略或全盘风险组合对比
      const leadProd = activeRiskProducts.sort(
        (a, b) => (paMap.get(b.id)?.latestValue ?? 0) - (paMap.get(a.id)?.latestValue ?? 0)
      )[0];
      const benchInfo = leadProd
        ? resolveBenchmarkSeries(leadProd, benchmarks, products, lang)
        : null;
      chartPrimaryLabel = tr(lang, '风险盘组合净值', '風險盤組合淨值', 'Risk Portfolio NAV');
      chartBenchmarkLabel = benchInfo?.label ?? null;
      benchmarkName = chartBenchmarkLabel;
      chartPoints = buildNormalizedComparisonSeries(
        aggSeries.map((pt) => ({ date: pt.date, nav: pt.nav })),
        benchInfo?.series ?? null,
        30
      );
      if (chartPoints.length >= 2) {
        const endPt = chartPoints[chartPoints.length - 1];
        if (endPt.benchmark !== null) {
          benchmarkAlphaPct = endPt.primary - endPt.benchmark;
        }
      }
      // 防止未使用 prev 警告
      void prev;
    }

    // 当期阶段累计收益率
    let stageInv = 0;
    let stagePnl = 0;
    for (const p of activeRiskProducts) {
      const pa = paMap.get(p.id)!;
      const bd = computeProductStageBreakdown(p, pa, profitRecords, slice.commissionRecords, 1);
      stageInv += bd.currentInvested;
      stagePnl += bd.currentCombinedPnl;
    }
    if (stageInv > 0) {
      cumulativeReturnPct = stagePnl / stageInv;
    }
  }

  // 自动生成冷静客观的当日简评（遵循 Author Writing DNA：零破折号、零分号、零反问、零套话）
  const summaryLines: string[] = [];
  if (isProtected) {
    const isPrepaid = analytics.interest.unpaidBalance < 0;
    const prepaidAmt = Math.abs(analytics.interest.unpaidBalance);
    if (lang === 'en') {
      summaryLines.push(
        `As of ${asOfDate}, active principal stands at ${fmtCurrency(analytics.netInvested)} under a ${fixedRate ? fmtPct(fixedRate) : 'fixed'} annual principal-protected agreement, accruing ${fmtCurrencyExact(dailyAccruedInterest)} per day.`
      );
      summaryLines.push(
        isPrepaid
          ? `Cumulative accrued interest totals ${fmtCurrency(analytics.interest.totalAccrued)}, while ${fmtCurrency(analytics.interest.totalPaid)} has already been distributed, leaving an advance credit of ${fmtCurrency(prepaidAmt)} to offset future interest or reduce principal.`
          : `Cumulative accrued interest totals ${fmtCurrency(analytics.interest.totalAccrued)}, with ${fmtCurrency(analytics.interest.totalPaid)} already distributed and ${fmtCurrency(analytics.interest.unpaidBalance)} pending settlement.`
      );
    } else if (lang === 'zh-hant') {
      summaryLines.push(
        `截至 ${asOfDate}，在途本金為 ${fmtCurrency(analytics.netInvested)}，按年化 ${fixedRate ? fmtPct(fixedRate) : '固定'} 協議每日計息 ${fmtCurrencyExact(dailyAccruedInterest)}。`
      );
      summaryLines.push(
        isPrepaid
          ? `累計應計利息 ${fmtCurrency(analytics.interest.totalAccrued)}，此前累計已發放 ${fmtCurrency(analytics.interest.totalPaid)}，超出應計部分 ${fmtCurrency(prepaidAmt)} 記為預付抵扣，可用於抵扣後續利息或提前核減投資額度。`
          : `累計應計利息 ${fmtCurrency(analytics.interest.totalAccrued)}，其中已發放 ${fmtCurrency(analytics.interest.totalPaid)}，待結算應計利息 ${fmtCurrency(analytics.interest.unpaidBalance)}，本息總權益為 ${fmtCurrency(analytics.protectedTotalEquity)}。`
      );
    } else {
      summaryLines.push(
        `截至 ${asOfDate}，在途本金为 ${fmtCurrency(analytics.netInvested)}，按年化 ${fixedRate ? fmtPct(fixedRate) : '固定'} 保本协议按日计息，今日新增应计利息 ${fmtCurrencyExact(dailyAccruedInterest)}。`
      );
      summaryLines.push(
        isPrepaid
          ? `累计应计利息 ${fmtCurrency(analytics.interest.totalAccrued)}，此前累计已发放 ${fmtCurrency(analytics.interest.totalPaid)}，超出应计部分 ${fmtCurrency(prepaidAmt)} 记为预付抵扣，可用于抵扣后续利息或提前核减投资额度。`
          : `累计应计利息 ${fmtCurrency(analytics.interest.totalAccrued)}，其中已发放 ${fmtCurrency(analytics.interest.totalPaid)}，未付应计利息 ${fmtCurrency(analytics.interest.unpaidBalance)}，本息总权益为 ${fmtCurrency(analytics.protectedTotalEquity)}。`
      );
    }
  } else {
    const activeOnly = strategies.filter((s) => s.status === 'active');
    const topMover = [...activeOnly].sort((a, b) => Math.abs(b.dailyPnl) - Math.abs(a.dailyPnl))[0];
    const cashFlowRow = activeOnly.find((s) => Math.abs(s.dailyCashFlow) > 1);
    const flatRows = activeOnly.filter((s) => s.isFlatDay);

    if (lang === 'en') {
      summaryLines.push(
        `As of ${asOfDate}, portfolio value is ${fmtCurrency(totalMarketValue)} with a daily real change of ${dailyRealPnl >= 0 ? '+' : ''}${fmtCurrency(dailyRealPnl)} (${fmtSignedPct(dailyReturnPct)}, cash-flow adjusted).`
      );
      if (topMover && Math.abs(topMover.dailyPnl) >= 1) {
        summaryLines.push(
          `Primary daily driver: ${topMover.platform} ${topMover.name} moved ${topMover.dailyPnl >= 0 ? '+' : ''}${fmtCurrency(topMover.dailyPnl)} (${fmtSignedPct(topMover.dailyReturn)}).`
        );
      } else if (flatRows.length > 0) {
        summaryLines.push(
          `All active risk strategies recorded flat equity on the latest valuation date.`
        );
      }
      if (cashFlowRow) {
        summaryLines.push(
          `Cash flow recorded on ${cashFlowRow.latestDate}: ${cashFlowRow.platform} ${cashFlowRow.name} ${cashFlowRow.dailyCashFlow >= 0 ? 'inflow' : 'outflow'} ${fmtCurrency(Math.abs(cashFlowRow.dailyCashFlow))}, excluded from daily return.`
        );
      }
    } else if (lang === 'zh-hant') {
      summaryLines.push(
        `截至 ${asOfDate}，當前市值為 ${fmtCurrency(totalMarketValue)}，當日真實變動 ${dailyRealPnl >= 0 ? '+' : ''}${fmtCurrency(dailyRealPnl)}（${fmtSignedPct(dailyReturnPct)}，已剔除出入金）。`
      );
      if (topMover && Math.abs(topMover.dailyPnl) >= 1) {
        summaryLines.push(
          `當日主要變動來自 ${topMover.platform} ${topMover.name}，單日 ${topMover.dailyPnl >= 0 ? '+' : ''}${fmtCurrency(topMover.dailyPnl)}（${fmtSignedPct(topMover.dailyReturn)}），最新淨值 ${fmtNav(topMover.unitNav)}。`
        );
      } else if (flatRows.length > 0) {
        summaryLines.push(`最近一個估值日各活躍策略權益持平，無新增浮動盈虧。`);
      }
      if (cashFlowRow) {
        summaryLines.push(
          `${cashFlowRow.platform} ${cashFlowRow.name} 於 ${cashFlowRow.latestDate} 發生${cashFlowRow.dailyCashFlow >= 0 ? '入金' : '出金'} ${fmtCurrency(Math.abs(cashFlowRow.dailyCashFlow))}，已於當日收益口徑中剔除。`
        );
      }
    } else {
      summaryLines.push(
        `截至 ${asOfDate}，当前市值为 ${fmtCurrency(totalMarketValue)}，当日真实变动 ${dailyRealPnl >= 0 ? '+' : ''}${fmtCurrency(dailyRealPnl)}（${fmtSignedPct(dailyReturnPct)}，已剔除出入金）。`
      );
      if (topMover && Math.abs(topMover.dailyPnl) >= 1) {
        summaryLines.push(
          `当日主要变动来自 ${topMover.platform} ${topMover.name}，单日 ${topMover.dailyPnl >= 0 ? '+' : ''}${fmtCurrency(topMover.dailyPnl)}（${fmtSignedPct(topMover.dailyReturn)}），最新单位净值 ${fmtNav(topMover.unitNav)}。`
        );
      } else if (flatRows.length > 0) {
        summaryLines.push(`最近一个估值日各活跃策略权益持平，处于空仓或未变动状态。`);
      }
      if (cashFlowRow) {
        summaryLines.push(
          `${cashFlowRow.platform} ${cashFlowRow.name} 在 ${cashFlowRow.latestDate} 发生${cashFlowRow.dailyCashFlow >= 0 ? '入金' : '出金'} ${fmtCurrency(Math.abs(cashFlowRow.dailyCashFlow))}，净值计算已做份额除权处理。`
        );
      }
    }
  }

  return {
    kind: 'daily',
    lang,
    asOfDate,
    generatedAt,
    portalUrl,
    investorId: investor.id,
    investorName,
    investorRole: role,
    isPrincipalProtected: isProtected,
    isDemo: investor.demo,
    fixedRate,
    protocolBadge,
    netPrincipal: analytics.netInvested,
    dailyAccruedInterest,
    cumulativeAccruedInterest: analytics.interest.totalAccrued,
    paidInterest: analytics.interest.totalPaid,
    unpaidInterest: analytics.interest.unpaidBalance,
    protectedTotalEquity: analytics.protectedTotalEquity,
    recentInterests,
    totalMarketValue,
    dailyRealPnl,
    dailyReturnPct,
    wtdReturnPct,
    mtdReturnPct,
    cumulativeReturnPct,
    benchmarkAlphaPct,
    benchmarkName,
    strategies,
    chartTitle,
    chartPrimaryLabel,
    chartBenchmarkLabel,
    chartPoints,
    summaryLines,
  };
}

/* ── 2. 构建管理后台投资周报模型 ── */

export function buildWeeklyReportModel(
  data: PlatformDataV2,
  options: { lang?: Lang; asOfDate?: string; adminNote?: string; portalUrl?: string } = {}
): WeeklyReportModel {
  const lang: Lang = options.lang ?? 'zh';
  const asOfDate = options.asOfDate || data.snapshotDate || new Date().toISOString().slice(0, 10);
  const { monday: weekStart, friday: weekEnd } = isoWeekBounds(asOfDate);
  const effectiveEnd = asOfDate < weekEnd ? asOfDate : weekEnd;
  const portalUrl = options.portalUrl || 'https://investment.qijunhao.xyz/app.html';
  const generatedAt = formatBeijingTimestamp();
  const adminNote = (options.adminNote || '').trim();

  const summary = computePlatformSummary(data);
  const realProducts = data.products.filter((p) => !p.demo && p.status !== 'closed');
  const paMap = new Map<string, ProductAnalytics>();
  for (const p of data.products) {
    paMap.set(p.id, computeProductAnalytics(p, data.profitRecords));
  }

  // 各策略本周涨跌与超额
  const strategies: WeeklyReportStrategyRow[] = realProducts
    .map((p) => {
      const pa = paMap.get(p.id)!;
      const series = pa.navSeries.filter((pt) => pt.date <= effectiveEnd);
      const last = series.at(-1);
      let base = series[0];
      for (const pt of series) {
        if (pt.date < weekStart) base = pt;
        else break;
      }

      const weekCf = cashFlowInRange(p, weekStart, effectiveEnd);
      const weeklyPnl =
        last && base && last.date > base.date ? last.value - base.value - weekCf : 0;
      const weeklyReturn =
        last && base && last.date > base.date && base.unitNav > 0
          ? last.unitNav / base.unitNav - 1
          : 0;

      const benchInfo = resolveBenchmarkSeries(p, data.benchmarks, data.products, lang);
      let weeklyBenchmarkReturn: number | null = null;
      let weeklyAlpha: number | null = null;
      if (benchInfo && last && base && last.date > base.date) {
        const bStart = alignPointAtOrBefore(benchInfo.series, base.date);
        const bEnd = alignPointAtOrBefore(benchInfo.series, last.date);
        if (bStart && bStart > 0 && bEnd && bEnd > 0) {
          weeklyBenchmarkReturn = bEnd / bStart - 1;
          weeklyAlpha = weeklyReturn - weeklyBenchmarkReturn;
        }
      }

      const notionalPts = (p.notionalNavHistory || []).filter((pt) => pt.date <= effectiveEnd);
      const notionalNavLatest = notionalPts.length > 0 ? notionalPts[notionalPts.length - 1].value : null;

      return {
        productId: p.id,
        name: localizeProductName(p.name, lang),
        platform: localizePlatformName(p.platform, lang),
        status: p.status,
        latestDate: last?.date || effectiveEnd,
        latestValue: last?.value ?? pa.latestValue,
        weeklyPnl,
        weeklyReturn,
        weeklyBenchmarkReturn,
        weeklyAlpha,
        benchmarkLabel: benchInfo?.label ?? null,
        currentPhaseReturn: pa.currentPhase ? pa.currentPhaseReturn : pa.displayReturn,
        currentPhaseMaxDrawdown: pa.currentPhase ? pa.currentPhaseMaxDrawdown : pa.displayMaxDrawdown,
        notionalNavLatest,
      };
    })
    .sort((a, b) => b.latestValue - a.latestValue);

  // 全盘风险盘每日序列 -> 本周真实变动 + 近 10 个交易日逐日盈亏柱状图 + 近 20 日净值走势
  const aggSeries = buildAggregateRiskDailySeries(data.products, paMap, effectiveEnd);
  let weeklyRealPnl = 0;
  let weeklyReturnPct = 0;
  if (aggSeries.length >= 2) {
    const last = aggSeries[aggSeries.length - 1];
    let base = aggSeries[0];
    for (const pt of aggSeries) {
      if (pt.date < weekStart) base = pt;
      else break;
    }
    weeklyRealPnl = aggSeries
      .filter((pt) => pt.date >= weekStart && pt.date <= effectiveEnd)
      .reduce((s, pt) => s + pt.dailyPnl, 0);
    weeklyReturnPct =
      base && base.date < last.date && base.nav > 0 ? last.nav / base.nav - 1 : 0;
  }

  const dailyBars: WeeklyDailyPnlBar[] = aggSeries.slice(-10).map((pt) => ({
    date: pt.date,
    pnl: pt.dailyPnl,
    returnPct: pt.dailyReturn,
  }));

  const mainBenchSeries =
    data.benchmarks.zhongtaiComposite.length > 0
      ? {
          label: tr(lang, '宽基综合基准', '寬基綜合基準', 'Equity+Gold Blend'),
          series: data.benchmarks.zhongtaiComposite,
        }
      : data.benchmarks.csi1000.length > 0
        ? {
            label: tr(lang, '中证 1000', '中證 1000', 'CSI 1000'),
            series: data.benchmarks.csi1000,
          }
        : null;

  const chartPoints = buildNormalizedComparisonSeries(
    aggSeries.map((pt) => ({ date: pt.date, nav: pt.nav })),
    mainBenchSeries?.series ?? null,
    20
  );

  // 保本负债明细与周息成本
  const liabilities: WeeklyLiabilityRow[] = summary.investorLiabilities
    .filter((r) => r.role === 'fixed_protected' && r.netPrincipal > 0)
    .map((r) => ({
      investorId: r.investorId,
      name: localizeInvestorName(r.name, lang),
      fixedRate: r.fixedRate,
      principal: r.netPrincipal,
      weeklyInterestCost: r.fixedRate ? (r.netPrincipal * r.fixedRate * 7) / 365 : 0,
      accruedInterest: r.accruedInterest,
      paidInterest: r.paidInterest,
      unpaidInterest: r.unpaidInterest,
    }));

  const weeklyFixedInterestBurn = liabilities.reduce((s, r) => s + r.weeklyInterestCost, 0);
  const liabilityCoverageRatio =
    summary.totalProtectedLiability > 0
      ? (summary.totalRiskValue + summary.cashReserveValue) / summary.totalProtectedLiability
      : null;

  // 中信期货阶段三 65万分红线 / 45万预警线监测
  const citicProd = data.products.find((p) => p.id === 'NEW-1776613360355');
  const citicPa = citicProd ? paMap.get(citicProd.id) : null;
  const citicWatch =
    citicProd && citicPa && citicProd.status === 'active'
      ? {
          active: true,
          latestValue: citicPa.latestValue,
          dividendLine: 650_000,
          alertLine: 450_000,
          gapToDividend: 650_000 - citicPa.latestValue,
          bufferAboveAlert: citicPa.latestValue - 450_000,
        }
      : null;

  // 本周资金与收益事件（涵盖已清盘与现金备用金账户的转出转入流水）
  const weeklyEvents: WeeklyEventRow[] = [];
  for (const p of data.products.filter((item) => !item.demo)) {
    for (const tx of p.transactions) {
      if (tx.date >= weekStart && tx.date <= effectiveEnd) {
        weeklyEvents.push({
          date: tx.date,
          category:
            tx.type === 'deposit'
              ? tr(lang, '策略入金', '策略入金', 'Inflow')
              : tr(lang, '策略出金', '策略出金', 'Outflow'),
          subject: `${localizePlatformName(p.platform, lang)} · ${localizeProductName(p.name, lang)}`,
          amount: tx.type === 'deposit' ? tx.amount : -tx.amount,
          note: tx.note,
        });
      }
    }
  }
  for (const pr of data.profitRecords) {
    if (pr.date >= weekStart && pr.date <= effectiveEnd) {
      const prod = data.products.find((p) => p.id === pr.productId);
      weeklyEvents.push({
        date: pr.date,
        category: tr(lang, '利润提取', '利潤提取', 'Profit Extraction'),
        subject: prod ? localizeProductName(prod.name, lang) : pr.productId,
        amount: pr.amount,
        note: pr.note,
      });
    }
  }
  for (const cm of data.commissionRecords) {
    if (cm.date >= weekStart && cm.date <= effectiveEnd) {
      weeklyEvents.push({
        date: cm.date,
        category: tr(lang, '管理人分成', '管理人分成', 'Commission'),
        subject: cm.managerName,
        amount: -cm.amount,
        note: cm.note,
      });
    }
  }
  for (const ir of data.interestRecords) {
    if (ir.date >= weekStart && ir.date <= effectiveEnd) {
      const inv = data.investors.find((i) => i.id === ir.investorId);
      const isPassThrough = !isCountedInterestRecord(ir);
      weeklyEvents.push({
        date: ir.date,
        category: isPassThrough
          ? tr(lang, '代持转付（非利息）', '代持轉付（非利息）', 'Pass-Through (Non-Interest)')
          : tr(lang, '投资人派息', '投資人派息', 'Interest Payout'),
        subject: inv ? localizeInvestorName(inv.name, lang) : ir.investorId,
        amount: -ir.amount,
        note: localizeCommonNote(ir.note, lang),
      });
    }
  }
  weeklyEvents.sort((a, b) => b.date.localeCompare(a.date));

  const riskStrategies = strategies.filter((s) => {
    const prod = data.products.find((p) => p.id === s.productId);
    return prod && !prod.excludeFromRiskTotal && prod.category !== 'cash';
  });
  const bestStrat = [...riskStrategies].sort((a, b) => b.weeklyPnl - a.weeklyPnl)[0];
  const worstStrat = [...riskStrategies].sort((a, b) => a.weeklyPnl - b.weeklyPnl)[0];
  const summaryLines: string[] = [];
  if (lang === 'en') {
    summaryLines.push(
      `Week ${weekStart} to ${effectiveEnd}: total AUM stands at ${fmtCurrency(summary.totalAum)} with weekly real risk P&L of ${weeklyRealPnl >= 0 ? '+' : ''}${fmtCurrency(weeklyRealPnl)} (${fmtSignedPct(weeklyReturnPct)}).`
    );
    if (bestStrat && worstStrat && bestStrat.productId !== worstStrat.productId) {
      summaryLines.push(
        `Top contributor: ${bestStrat.platform} ${bestStrat.name} (${bestStrat.weeklyPnl >= 0 ? '+' : ''}${fmtCurrency(bestStrat.weeklyPnl)}, ${fmtSignedPct(bestStrat.weeklyReturn)}). Lagging: ${worstStrat.platform} ${worstStrat.name} (${worstStrat.weeklyPnl >= 0 ? '+' : ''}${fmtCurrency(worstStrat.weeklyPnl)}, ${fmtSignedPct(worstStrat.weeklyReturn)}).`
      );
    }
    summaryLines.push(
      `Fixed-protected liabilities total ${fmtCurrency(summary.totalProtectedLiability)} (weekly interest accrual ${fmtCurrency(weeklyFixedInterestBurn)}), covered at ${liabilityCoverageRatio !== null ? `${liabilityCoverageRatio.toFixed(2)}x` : 'N/A'}.`
    );
  } else if (lang === 'zh-hant') {
    summaryLines.push(
      `本週（${weekStart} 至 ${effectiveEnd}）平台總管理規模 ${fmtCurrency(summary.totalAum)}，風險盤剔除出入金後真實變動 ${weeklyRealPnl >= 0 ? '+' : ''}${fmtCurrency(weeklyRealPnl)}（${fmtSignedPct(weeklyReturnPct)}）。`
    );
    if (bestStrat && worstStrat && bestStrat.productId !== worstStrat.productId) {
      summaryLines.push(
        `表現居前的是 ${bestStrat.platform} ${bestStrat.name}（${bestStrat.weeklyPnl >= 0 ? '+' : ''}${fmtCurrency(bestStrat.weeklyPnl)}，${fmtSignedPct(bestStrat.weeklyReturn)}），偏弱的是 ${worstStrat.platform} ${worstStrat.name}（${worstStrat.weeklyPnl >= 0 ? '+' : ''}${fmtCurrency(worstStrat.weeklyPnl)}，${fmtSignedPct(worstStrat.weeklyReturn)}）。`
      );
    }
    summaryLines.push(
      `固定保本負債合計 ${fmtCurrency(summary.totalProtectedLiability)}，本週應計利息成本約 ${fmtCurrency(weeklyFixedInterestBurn)}，風險資產與現金儲備覆蓋倍數為 ${liabilityCoverageRatio !== null ? `${liabilityCoverageRatio.toFixed(2)}x` : '—'}。`
    );
  } else {
    summaryLines.push(
      `本周（${weekStart} 至 ${effectiveEnd}）平台总管理规模 ${fmtCurrency(summary.totalAum)}，风险盘剔除出入金后真实变动 ${weeklyRealPnl >= 0 ? '+' : ''}${fmtCurrency(weeklyRealPnl)}（${fmtSignedPct(weeklyReturnPct)}）。`
    );
    if (bestStrat && worstStrat && bestStrat.productId !== worstStrat.productId) {
      summaryLines.push(
        `单周贡献居前的是 ${bestStrat.platform} ${bestStrat.name}（${bestStrat.weeklyPnl >= 0 ? '+' : ''}${fmtCurrency(bestStrat.weeklyPnl)}，${fmtSignedPct(bestStrat.weeklyReturn)}），走弱的是 ${worstStrat.platform} ${worstStrat.name}（${worstStrat.weeklyPnl >= 0 ? '+' : ''}${fmtCurrency(worstStrat.weeklyPnl)}，${fmtSignedPct(worstStrat.weeklyReturn)}）。`
      );
    }
    summaryLines.push(
      `固定保本负债合计 ${fmtCurrency(summary.totalProtectedLiability)}，本周应计利息成本约 ${fmtCurrency(weeklyFixedInterestBurn)}，当前风险资产加现金储备的覆盖倍数为 ${liabilityCoverageRatio !== null ? `${liabilityCoverageRatio.toFixed(2)}x` : '—'}。`
    );
  }

  return {
    kind: 'weekly',
    lang,
    asOfDate,
    weekStart,
    weekEnd: effectiveEnd,
    generatedAt,
    portalUrl,
    adminNote,
    totalAum: summary.totalAum,
    totalRiskValue: summary.totalRiskValue,
    cashReserveValue: summary.cashReserveValue,
    weeklyRealPnl,
    weeklyReturnPct,
    protectedLiabilityTotal: summary.totalProtectedLiability,
    liabilityCoverageRatio,
    weeklyFixedInterestBurn,
    totalExtractedProfit: summary.totalExtractedProfit,
    retainedSurplus: summary.retainedSurplus,
    citicWatch,
    strategies,
    liabilities,
    chartTitle: tr(
      lang,
      '近 20 个交易日风险盘净值 vs 综合基准',
      '近 20 個交易日風險盤淨值 vs 綜合基準',
      'Last 20 Trading Days Risk NAV vs Benchmark'
    ),
    chartPrimaryLabel: tr(lang, '风险盘组合净值', '風險盤組合淨值', 'Risk Portfolio NAV'),
    chartBenchmarkLabel: mainBenchSeries?.label ?? null,
    chartPoints,
    dailyBars,
    weeklyEvents,
    summaryLines,
  };
}

/* ── 3. 纯矢量 SVG 图表渲染（PDF 放大无锯齿） ── */

function renderComparisonSvg(
  points: ReportChartSeriesPoint[],
  primaryLabel: string,
  benchmarkLabel: string | null
): string {
  if (points.length < 2) return '';
  const W = 680;
  const H = 152;
  const padL = 48;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const vals: number[] = [];
  for (const pt of points) {
    vals.push(pt.primary);
    if (pt.benchmark !== null) vals.push(pt.benchmark);
  }
  let minV = Math.min(...vals, 1.0);
  let maxV = Math.max(...vals, 1.0);
  const span = Math.max(0.012, maxV - minV);
  minV -= span * 0.14;
  maxV += span * 0.14;

  const xOf = (idx: number) =>
    padL + (points.length === 1 ? innerW / 2 : (idx / (points.length - 1)) * innerW);
  const yOf = (v: number) => padT + ((maxV - v) / (maxV - minV)) * innerH;

  const primaryCoords = points.map((pt, i) => `${xOf(i).toFixed(1)},${yOf(pt.primary).toFixed(1)}`);
  const primaryPath = `M ${primaryCoords.join(' L ')}`;
  const areaPath = `${primaryPath} L ${xOf(points.length - 1).toFixed(1)},${(padT + innerH).toFixed(1)} L ${xOf(0).toFixed(1)},${(padT + innerH).toFixed(1)} Z`;

  const benchSegs = points
    .map((pt, i) => (pt.benchmark !== null ? `${xOf(i).toFixed(1)},${yOf(pt.benchmark).toFixed(1)}` : null))
    .filter((s): s is string => Boolean(s));
  const benchPath = benchSegs.length >= 2 ? `M ${benchSegs.join(' L ')}` : '';

  const ticks = [maxV, (maxV + minV) / 2, minV];
  const gridSvg = ticks
    .map((tv) => {
      const y = yOf(tv).toFixed(1);
      const pctStr = `${(tv - 1) >= 0 ? '+' : ''}${((tv - 1) * 100).toFixed(1)}%`;
      return `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#E2E8F0" stroke-width="1" stroke-dasharray="3 3" />
        <text x="${padL - 7}" y="${Number(y) + 3.5}" text-anchor="end" font-size="9.5" fill="#64748B" font-family="'DM Mono', ui-monospace, monospace">${pctStr}</text>
      `;
    })
    .join('');

  const zeroY = yOf(1.0);
  const zeroLine =
    zeroY >= padT && zeroY <= padT + innerH
      ? `<line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${W - padR}" y2="${zeroY.toFixed(1)}" stroke="#CBD5E1" stroke-width="1" />`
      : '';

  const xIndices = Array.from(
    new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])
  );
  const xLabelsSvg = xIndices
    .map((idx) => {
      const anchor = idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle';
      return `<text x="${xOf(idx).toFixed(1)}" y="${H - 7}" text-anchor="${anchor}" font-size="9.5" fill="#64748B" font-family="'DM Mono', ui-monospace, monospace">${points[idx].date.slice(5)}</text>`;
    })
    .join('');

  const last = points[points.length - 1];
  const lastPx = xOf(points.length - 1).toFixed(1);
  const lastPy = yOf(last.primary).toFixed(1);
  const lastPrimaryPct = fmtSignedPct(last.primary - 1);
  const lastBenchPct = last.benchmark !== null ? fmtSignedPct(last.benchmark - 1) : null;

  return `
    <div class="svg-legend">
      <span class="leg-item"><i class="leg-line leg-primary"></i>${escHtml(primaryLabel)} <strong>${lastPrimaryPct}</strong></span>
      ${
        benchmarkLabel && lastBenchPct
          ? `<span class="leg-item"><i class="leg-line leg-bench"></i>${escHtml(benchmarkLabel)} <strong>${lastBenchPct}</strong></span>`
          : ''
      }
    </div>
    <svg viewBox="0 0 ${W} ${H}" width="100%" height="152" xmlns="http://www.w3.org/2000/svg" role="img">
      <defs>
        <linearGradient id="khAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1A4B8C" stop-opacity="0.14" />
          <stop offset="100%" stop-color="#1A4B8C" stop-opacity="0.01" />
        </linearGradient>
      </defs>
      ${gridSvg}
      ${zeroLine}
      <path d="${areaPath}" fill="url(#khAreaGrad)" />
      ${benchPath ? `<path d="${benchPath}" fill="none" stroke="#C88A2E" stroke-width="1.6" stroke-dasharray="4 3" />` : ''}
      <path d="${primaryPath}" fill="none" stroke="#1A4B8C" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />
      <circle cx="${lastPx}" cy="${lastPy}" r="3.4" fill="#1A4B8C" stroke="#FFFFFF" stroke-width="1.5" />
      ${xLabelsSvg}
    </svg>
  `;
}

function renderDailyPnlBarSvg(bars: WeeklyDailyPnlBar[], lang: Lang): string {
  if (bars.length === 0) return '';
  const W = 680;
  const H = 148;
  const padL = 56;
  const padR = 16;
  const padT = 22;
  const padB = 26;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const maxAbs = Math.max(1000, ...bars.map((b) => Math.abs(b.pnl)));
  const zeroY = padT + innerH / 2;
  const slotW = innerW / bars.length;
  const barW = Math.min(34, Math.max(14, slotW * 0.56));

  const barRects = bars
    .map((b, i) => {
      const cx = padL + i * slotW + slotW / 2;
      const h = (Math.abs(b.pnl) / maxAbs) * (innerH / 2 - 6);
      const isPos = b.pnl >= 0;
      const y = isPos ? zeroY - h : zeroY;
      const fill = Math.abs(b.pnl) < 1 ? '#CBD5E1' : isPos ? '#15803D' : '#DC2626';
      const labelY = isPos ? y - 4 : y + h + 10;
      const shortVal =
        Math.abs(b.pnl) < 1
          ? '0'
          : `${isPos ? '+' : ''}${fmtCurrencyCompact(b.pnl, lang).replace('¥', '')}`;
      return `
        <rect x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1.5, h).toFixed(1)}" rx="3" fill="${fill}" opacity="0.88" />
        <text x="${cx.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" font-size="8.5" fill="${Math.abs(b.pnl) < 1 ? '#94A3B8' : fill}" font-family="'DM Mono', ui-monospace, monospace">${escHtml(shortVal)}</text>
        <text x="${cx.toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="9" fill="#64748B" font-family="'DM Mono', ui-monospace, monospace">${b.date.slice(5)}</text>
      `;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" width="100%" height="148" xmlns="http://www.w3.org/2000/svg" role="img">
      <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="#F1F5F9" stroke-width="1" />
      <line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${W - padR}" y2="${zeroY.toFixed(1)}" stroke="#94A3B8" stroke-width="1" />
      <line x1="${padL}" y1="${padT + innerH}" x2="${W - padR}" y2="${padT + innerH}" stroke="#F1F5F9" stroke-width="1" />
      <text x="${padL - 7}" y="${zeroY + 3}" text-anchor="end" font-size="9" fill="#64748B" font-family="'DM Mono', ui-monospace, monospace">0</text>
      ${barRects}
    </svg>
  `;
}

/* ── 4. 统一私行级 A4 印刷样式表（同心连续曲率超椭圆圆角） ── */

const REPORT_BASE_CSS = `
  @page { size: A4 portrait; margin: 11mm 12mm; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #FFFFFF;
    color: #0F172A;
    font-family: 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', 'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    font-size: 11.5px;
    line-height: 1.5;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .page {
    width: 100%;
    max-width: 720px;
    margin: 0 auto;
    padding: 2px 0 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .page-break {
    break-before: page;
    page-break-before: always;
    padding-top: 2px;
  }
  .brand-bar {
    height: 3.5px;
    width: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, #1A4B8C 0%, #2C67B5 70%, #C88A2E 100%);
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    padding-bottom: 10px;
    border-bottom: 1px solid #E2E8F0;
  }
  .brand-left {
    display: flex;
    align-items: center;
    gap: 11px;
  }
  .monogram {
    width: 34px;
    height: 34px;
    border-radius: 9px;
    corner-shape: superellipse(1.25);
    background: #1A4B8C;
    color: #FFFFFF;
    font-weight: 700;
    font-size: 13px;
    letter-spacing: 0.04em;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .kicker {
    font-size: 9.5px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: #1A4B8C;
    font-weight: 600;
  }
  h1 {
    margin: 2px 0 0;
    font-size: 18px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: #0F172A;
    line-height: 1.25;
  }
  .header-right {
    text-align: right;
    flex-shrink: 0;
  }
  .pill {
    display: inline-block;
    padding: 3px 9px;
    border-radius: 999px;
    background: #EFF5FF;
    color: #1A4B8C;
    border: 1px solid rgba(26, 75, 140, 0.18);
    font-size: 10px;
    font-weight: 600;
  }
  .date-meta {
    margin-top: 5px;
    font-size: 10px;
    color: #64748B;
    font-family: 'DM Mono', ui-monospace, monospace;
    font-variant-numeric: tabular-nums;
  }
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 9px;
  }
  .kpi-card {
    background: #F8FAFC;
    border: 1px solid #E2E8F0;
    border-radius: 12px;
    corner-shape: superellipse(1.25);
    padding: 10px 11px;
    min-width: 0;
  }
  .kpi-card.emphasis {
    background: #F3F7FD;
    border-color: rgba(26, 75, 140, 0.22);
  }
  .kpi-label {
    font-size: 9.8px;
    color: #64748B;
    font-weight: 500;
    line-height: 1.3;
    overflow-wrap: break-word;
  }
  .kpi-val {
    margin-top: 4px;
    font-size: 15.5px;
    font-weight: 700;
    letter-spacing: -0.02em;
    font-family: 'DM Mono', ui-monospace, monospace;
    font-variant-numeric: tabular-nums;
    color: #0F172A;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }
  .kpi-sub {
    margin-top: 3px;
    font-size: 9.4px;
    color: #64748B;
    font-variant-numeric: tabular-nums;
    line-height: 1.35;
    overflow-wrap: break-word;
  }
  .up { color: #15803D !important; }
  .down { color: #DC2626 !important; }
  .muted { color: #64748B; }
  .mono {
    font-family: 'DM Mono', ui-monospace, monospace;
    font-variant-numeric: tabular-nums;
  }
  .section {
    border: 1px solid #E2E8F0;
    border-radius: 14px;
    corner-shape: superellipse(1.25);
    padding: 12px 14px;
    background: #FFFFFF;
  }
  .section-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 4px 12px;
    margin-bottom: 8px;
  }
  .section-title {
    font-size: 12px;
    font-weight: 700;
    color: #0F172A;
    letter-spacing: -0.01em;
  }
  .section-sub {
    font-size: 9.8px;
    color: #64748B;
  }
  .table-wrap {
    width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 10.4px;
  }
  th {
    text-align: left;
    font-size: 9.3px;
    font-weight: 600;
    line-height: 1.3;
    color: #64748B;
    padding: 5px 7px 6px;
    border-bottom: 1px solid #E2E8F0;
    white-space: normal;
  }
  td {
    padding: 6.5px 7px;
    border-bottom: 1px solid #F1F5F9;
    vertical-align: middle;
  }
  th.num + th:not(.num),
  td.num + td:not(.num) {
    padding-left: 12px;
  }
  tr:last-child td { border-bottom: none; }
  .num { text-align: right; font-family: 'DM Mono', ui-monospace, monospace; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .tag {
    display: inline-block;
    padding: 1.5px 7px;
    border-radius: 6px;
    corner-shape: superellipse(1.25);
    font-size: 9.2px;
    font-weight: 500;
    background: #F1F5F9;
    color: #334155;
    white-space: nowrap;
  }
  .tag-warn { background: #FEF3C7; color: #92400E; }
  .tag-ok { background: #DCFCE7; color: #166534; }
  .svg-legend {
    display: flex;
    gap: 14px;
    align-items: center;
    margin-bottom: 4px;
    font-size: 10px;
    color: #475569;
  }
  .leg-item { display: inline-flex; align-items: center; gap: 5px; }
  .leg-line { display: inline-block; width: 14px; height: 2px; border-radius: 2px; }
  .leg-primary { background: #1A4B8C; }
  .leg-bench { border-top: 2px dashed #C88A2E; height: 0; }
  .brief-box {
    background: #F8FAFC;
    border-left: 3px solid #1A4B8C;
    border-radius: 0 10px 10px 0;
    padding: 9px 12px;
  }
  .brief-box p {
    margin: 0 0 4px;
    font-size: 10.8px;
    color: #1E293B;
    line-height: 1.58;
  }
  .brief-box p:last-child { margin-bottom: 0; }
  .two-col {
    display: grid;
    grid-template-columns: 1.35fr 1fr;
    gap: 10px;
  }
  .watch-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 5px 0;
    border-bottom: 1px solid #F1F5F9;
    font-size: 10.4px;
  }
  .watch-row:last-child { border-bottom: none; }
  .footer {
    margin-top: 2px;
    padding-top: 8px;
    border-top: 1px solid #E2E8F0;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 9.2px;
    color: #64748B;
  }
  .footer a { color: #1A4B8C; text-decoration: none; font-family: 'DM Mono', ui-monospace, monospace; word-break: break-all; }
  @media screen {
    body { padding: 10px 12px 16px; }
  }
  @media screen and (max-width: 640px) {
    body { padding: 8px 8px 14px; font-size: 11px; }
    .header { flex-direction: column; gap: 8px; }
    .header-right { text-align: left; }
    h1 { font-size: 15.5px; }
    .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
    .kpi-card { padding: 9px 10px; }
    .kpi-val { font-size: 13.5px; }
    .two-col { grid-template-columns: 1fr; }
    .section { padding: 10px 10px; }
    .svg-legend { flex-wrap: wrap; gap: 6px 12px; }
    .footer { flex-direction: column; align-items: flex-start; gap: 4px; }
  }
  @media screen and (max-width: 520px) {
    .table-wrap { overflow-x: visible; }
    table.resp-table, table.resp-table tbody { display: block; width: 100%; }
    table.resp-table thead { display: none; }
    table.resp-table tbody tr {
      display: block;
      border: 1px solid #E2E8F0;
      border-radius: 10px;
      corner-shape: superellipse(1.25);
      background: #F8FAFC;
      padding: 8px 10px;
      margin-bottom: 7px;
    }
    table.resp-table tbody tr:last-child { margin-bottom: 0; }
    table.resp-table tbody td {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 10px;
      padding: 3px 0;
      border-bottom: none;
      text-align: right;
      font-size: 10.6px;
      white-space: normal;
    }
    table.resp-table tbody td.num { white-space: nowrap; }
    table.resp-table tbody td::before {
      content: attr(data-label);
      font-family: 'PingFang SC', 'DM Sans', -apple-system, sans-serif;
      font-size: 9.5px;
      font-weight: 500;
      color: #64748B;
      text-align: left;
      flex-shrink: 0;
    }
    table.resp-table tbody td.cell-primary {
      display: block;
      text-align: left;
      padding: 0 0 5px;
      margin-bottom: 4px;
      border-bottom: 1px solid #E2E8F0;
      font-size: 11px;
    }
    table.resp-table tbody td.cell-primary::before { display: none; }
    table.resp-table tbody td[colspan] {
      display: block;
      text-align: left;
      padding: 2px 0;
    }
    table.resp-table tbody td[colspan]::before { display: none; }
    table.resp-table td.num + td:not(.num) { padding-left: 0; }
  }
`;

/* ── 5. 渲染单页投资日报 HTML ── */

export function renderDailyReportHtml(model: DailyReportModel): string {
  const { lang } = model;
  const docTitle = tr(
    lang,
    `恺皓资本 · 投资日报 (${model.investorName} · ${model.asOfDate})`,
    `愷皓資本 · 投資日報 (${model.investorName} · ${model.asOfDate})`,
    `KaiHao Capital · Daily Report (${model.investorName} · ${model.asOfDate})`
  );
  const kicker = tr(lang, 'KAIHAO CAPITAL · 投资日报', 'KAIHAO CAPITAL · 投資日報', 'KAIHAO CAPITAL · DAILY BRIEFING');
  const heading = tr(
    lang,
    `${model.investorName} · 每日资产简报`,
    `${model.investorName} · 每日資產簡報`,
    `${model.investorName} · Daily Portfolio Brief`
  );

  let kpiHtml = '';
  let bodyHtml = '';

  if (model.isPrincipalProtected) {
    kpiHtml = `
      <div class="kpi-grid">
        <div class="kpi-card emphasis">
          <div class="kpi-label">${tr(lang, '在途本金', '在途本金', 'Active Principal')}</div>
          <div class="kpi-val">${fmtCurrency(model.netPrincipal)}</div>
          <div class="kpi-sub">${tr(lang, '保本协议计息基数', '保本協議計息基數', 'Protected Basis')}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${tr(lang, '今日新增利息', '今日新增利息', 'Daily Accrual')}</div>
          <div class="kpi-val up">+${fmtCurrencyExact(model.dailyAccruedInterest)}</div>
          <div class="kpi-sub">${tr(lang, 'ACT/365 按日计息', 'ACT/365 按日計息', 'ACT/365 Daily')}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${tr(lang, '累计应计利息', '累計應計利息', 'Cumulative Interest')}</div>
          <div class="kpi-val">${fmtCurrency(model.cumulativeAccruedInterest)}</div>
          <div class="kpi-sub">${tr(lang, `已发 ${fmtCurrency(model.paidInterest)}`, `已發 ${fmtCurrency(model.paidInterest)}`, `Paid ${fmtCurrency(model.paidInterest)}`)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${tr(lang, '本息总权益', '本息總權益', 'Total Claim')}</div>
          <div class="kpi-val">${fmtCurrency(model.protectedTotalEquity)}</div>
          <div class="kpi-sub">${
            model.unpaidInterest < 0
              ? tr(
                  lang,
                  `已预付抵扣 ${fmtCurrency(Math.abs(model.unpaidInterest))}`,
                  `已預付抵扣 ${fmtCurrency(Math.abs(model.unpaidInterest))}`,
                  `Prepaid ${fmtCurrency(Math.abs(model.unpaidInterest))}`
                )
              : tr(
                  lang,
                  `待结 ${fmtCurrency(model.unpaidInterest)}`,
                  `待結 ${fmtCurrency(model.unpaidInterest)}`,
                  `Unpaid ${fmtCurrency(model.unpaidInterest)}`
                )
          }</div>
        </div>
      </div>
    `;

    const stratRowsHtml =
      model.strategies.length > 0
        ? model.strategies
            .map(
              (s) => `
              <tr>
                <td class="cell-primary"><strong>${escHtml(s.platform)}</strong> · ${escHtml(s.name)}</td>
                <td class="num" data-label="${tr(lang, '更新日期', '更新日期', 'Date')}">${escHtml(s.latestDate)}</td>
                <td class="num" data-label="${tr(lang, '策略最新规模', '策略最新規模', 'Latest Size')}">${fmtCurrency(s.latestValue)}</td>
                <td class="num ${s.dailyReturn >= 0 ? 'up' : 'down'}" data-label="${tr(lang, '当日涨跌', '當日漲跌', '1D Change')}">${fmtSignedPct(s.dailyReturn)}</td>
                <td data-label="${tr(lang, '状态', '狀態', 'Status')}"><span class="tag ${s.status === 'active' ? 'tag-ok' : 'tag-warn'}">${escHtml(s.eventTag)}</span></td>
              </tr>
            `
            )
            .join('')
        : `<tr><td colspan="5" class="muted">${tr(lang, '当前资金统一由管理人风险池稳健运作并按协议计息', '當前資金統一由管理人風險池穩健運作並按協議計息', 'Capital is managed within the protected pool under fixed accrual terms.')}</td></tr>`;

    const payoutRowsHtml =
      model.recentInterests.length > 0
        ? model.recentInterests
            .map(
              (r) => `
              <tr>
                <td class="mono cell-primary">${escHtml(r.date)}</td>
                <td data-label="${tr(lang, '渠道', '渠道', 'Channel')}">${escHtml(r.platform)}</td>
                <td class="num up" data-label="${tr(lang, '实发金额', '實發金額', 'Amount')}">+${fmtCurrencyExact(r.amount)}</td>
                <td class="muted" data-label="${tr(lang, '备注', '備註', 'Note')}">${escHtml(r.note || '—')}</td>
              </tr>
            `
            )
            .join('')
        : `<tr><td colspan="4" class="muted">${tr(lang, '暂无历史派息记录，利息持续按日累计', '暫無歷史派息記錄，利息持續按日累計', 'No distributions yet; interest accrues daily.')}</td></tr>`;

    bodyHtml = `
      <div class="section">
        <div class="section-head">
          <div class="section-title">${tr(lang, '底层运作策略状态', '底層運作策略狀態', 'Underlying Strategy Status')}</div>
          <div class="section-sub">${tr(lang, '仅展示关联策略运行概况', '僅展示關聯策略運行概況', 'Overview of linked strategies')}</div>
        </div>
        <div class="table-wrap"><table class="resp-table">
          <thead>
            <tr>
              <th>${tr(lang, '策略与渠道', '策略與渠道', 'Strategy')}</th>
              <th class="num">${tr(lang, '更新日期', '更新日期', 'Date')}</th>
              <th class="num">${tr(lang, '策略最新规模', '策略最新規模', 'Latest Size')}</th>
              <th class="num">${tr(lang, '当日涨跌', '當日漲跌', '1D Change')}</th>
              <th>${tr(lang, '状态', '狀態', 'Status')}</th>
            </tr>
          </thead>
          <tbody>${stratRowsHtml}</tbody>
        </table></div>
      </div>

      <div class="section">
        <div class="section-head">
          <div class="section-title">${tr(lang, '最近派息记录', '最近派息記錄', 'Recent Interest Distributions')}</div>
          <div class="section-sub">${tr(lang, '完整明细请登录网站查看', '完整明細請登錄網站查看', 'Full ledger available online')}</div>
        </div>
        <div class="table-wrap"><table class="resp-table">
          <thead>
            <tr>
              <th>${tr(lang, '日期', '日期', 'Date')}</th>
              <th>${tr(lang, '渠道', '渠道', 'Channel')}</th>
              <th class="num">${tr(lang, '实发金额', '實發金額', 'Amount')}</th>
              <th>${tr(lang, '备注', '備註', 'Note')}</th>
            </tr>
          </thead>
          <tbody>${payoutRowsHtml}</tbody>
        </table></div>
      </div>
    `;
  } else {
    const dayCls = model.dailyRealPnl >= 0 ? 'up' : 'down';
    const wtdText = model.wtdReturnPct !== null ? fmtSignedPct(model.wtdReturnPct) : '—';
    const mtdText = model.mtdReturnPct !== null ? fmtSignedPct(model.mtdReturnPct) : '—';
    const alphaText =
      model.benchmarkAlphaPct !== null && model.benchmarkName
        ? `${tr(lang, '较', '較', 'vs ')}${model.benchmarkName} ${fmtSignedPct(model.benchmarkAlphaPct)}`
        : tr(lang, '当期份额净值口径', '當期份額淨值口徑', 'Current Phase TWR');

    kpiHtml = `
      <div class="kpi-grid">
        <div class="kpi-card emphasis">
          <div class="kpi-label">${tr(lang, '当前组合市值', '當前組合市值', 'Portfolio Value')}</div>
          <div class="kpi-val">${fmtCurrency(model.totalMarketValue)}</div>
          <div class="kpi-sub">${tr(lang, `数据日 ${model.asOfDate}`, `數據日 ${model.asOfDate}`, `As of ${model.asOfDate}`)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${tr(lang, '当日真实盈亏', '當日真實盈虧', 'Daily Real P&L')}</div>
          <div class="kpi-val ${dayCls}">${model.dailyRealPnl >= 0 ? '+' : ''}${fmtCurrency(model.dailyRealPnl)}</div>
          <div class="kpi-sub ${dayCls}">${fmtSignedPct(model.dailyReturnPct)} · ${tr(lang, '剔除出入金', '剔除出入金', 'CF-Adj.')}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${tr(lang, '本周 / 本月变动', '本週 / 本月變動', 'WTD / MTD')}</div>
          <div class="kpi-val ${(model.wtdReturnPct ?? 0) >= 0 ? 'up' : 'down'}">${wtdText}</div>
          <div class="kpi-sub">${tr(lang, '本月', '本月', 'MTD')} ${mtdText}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${tr(lang, '当期累计收益', '當期累計收益', 'Stage Return')}</div>
          <div class="kpi-val ${model.cumulativeReturnPct >= 0 ? 'up' : 'down'}">${fmtSignedPct(model.cumulativeReturnPct)}</div>
          <div class="kpi-sub">${escHtml(alphaText)}</div>
        </div>
      </div>
    `;

    const displayStrategies = model.strategies.slice(0, 9);
    const rowsHtml = displayStrategies
      .map(
        (s) => `
        <tr>
          <td class="cell-primary"><strong>${escHtml(s.platform)}</strong> · ${escHtml(s.name)}</td>
          <td class="num" data-label="${tr(lang, '最新日期', '最新日期', 'Date')}">${escHtml(s.latestDate)}</td>
          <td class="num" data-label="${tr(lang, '最新权益', '最新權益', 'Equity')}">${fmtCurrency(s.latestValue)}</td>
          <td class="num ${s.dailyPnl >= 0 ? 'up' : 'down'}" data-label="${tr(lang, '当日真实变动', '當日真實變動', '1D Change')}">${s.dailyPnl >= 0 ? '+' : ''}${fmtCurrency(s.dailyPnl)} (${fmtSignedPct(s.dailyReturn)})</td>
          <td class="num" data-label="${tr(lang, '单位净值', '單位淨值', 'Unit NAV')}">${fmtNav(s.unitNav)}</td>
          <td data-label="${tr(lang, '状态', '狀態', 'Status')}"><span class="tag ${s.dailyCashFlow !== 0 || s.status === 'winding_down' ? 'tag-warn' : 'tag-ok'}">${escHtml(s.eventTag)}</span></td>
        </tr>
      `
      )
      .join('');

    const chartBlock =
      model.chartPoints.length >= 2
        ? `
          <div class="section">
            <div class="section-head">
              <div class="section-title">${escHtml(model.chartTitle)}</div>
              <div class="section-sub">${tr(lang, '起点归一至 0.0% · 剔除出入金', '起點歸一至 0.0% · 剔除出入金', 'Rebased to 0.0% · Cash-flow adjusted')}</div>
            </div>
            ${renderComparisonSvg(model.chartPoints, model.chartPrimaryLabel, model.chartBenchmarkLabel)}
          </div>
        `
        : '';

    bodyHtml = `
      <div class="section">
        <div class="section-head">
          <div class="section-title">${tr(lang, '各策略当日变动', '各策略當日變動', 'Strategy Daily Breakdown')}</div>
          <div class="section-sub">${tr(lang, '详细历史走势与分阶段拆解请登录平台查看', '詳細歷史走勢與分階段拆解請登錄平台查看', 'Detailed history available in portal')}</div>
        </div>
        <div class="table-wrap"><table class="resp-table">
          <thead>
            <tr>
              <th>${tr(lang, '策略 / 渠道', '策略 / 渠道', 'Strategy')}</th>
              <th class="num">${tr(lang, '最新日期', '最新日期', 'Date')}</th>
              <th class="num">${tr(lang, '最新权益', '最新權益', 'Equity')}</th>
              <th class="num">${tr(lang, '当日真实变动', '當日真實變動', '1D Change')}</th>
              <th class="num">${tr(lang, '单位净值', '單位淨值', 'Unit NAV')}</th>
              <th>${tr(lang, '状态', '狀態', 'Status')}</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table></div>
      </div>
      ${chartBlock}
    `;
  }

  const briefHtml = `
    <div class="brief-box">
      ${model.summaryLines.map((line) => `<p>${escHtml(line)}</p>`).join('')}
    </div>
  `;

  return `<!DOCTYPE html>
<html lang="${lang === 'zh-hant' ? 'zh-TW' : lang === 'en' ? 'en' : 'zh-CN'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(docTitle)}</title>
  <style>${REPORT_BASE_CSS}</style>
</head>
<body>
  <div class="page">
    <div class="brand-bar"></div>
    <header class="header">
      <div class="brand-left">
        <div class="monogram">KH</div>
        <div>
          <div class="kicker">${escHtml(kicker)}</div>
          <h1>${escHtml(heading)}</h1>
        </div>
      </div>
      <div class="header-right">
        <span class="pill">${escHtml(model.protocolBadge)}</span>
        <div class="date-meta">${tr(lang, '基准日', '基準日', 'As of')} ${escHtml(model.asOfDate)}</div>
      </div>
    </header>

    ${kpiHtml}
    ${bodyHtml}
    ${briefHtml}

    <footer class="footer">
      <span>${tr(lang, '完整交互图表与流水明细请访问：', '完整互動圖表與流水明細請訪問：', 'Full interactive portal: ')}<a href="${escHtml(model.portalUrl)}">${escHtml(model.portalUrl.replace(/^https?:\/\//, ''))}</a></span>
      <span class="mono">${tr(lang, '生成于', '產生於', 'Generated')} ${escHtml(model.generatedAt)}</span>
    </footer>
  </div>
</body>
</html>`;
}

/* ── 6. 渲染双页管理后台投资周报 HTML ── */

export function renderWeeklyReportHtml(model: WeeklyReportModel): string {
  const { lang } = model;
  const docTitle = tr(
    lang,
    `恺皓资本 · 管理人投资周报 (${model.weekStart} ~ ${model.weekEnd})`,
    `愷皓資本 · 管理人投資週報 (${model.weekStart} ~ ${model.weekEnd})`,
    `KaiHao Capital · Weekly Manager Report (${model.weekStart} ~ ${model.weekEnd})`
  );

  const stratRows = model.strategies
    .map((s) => {
      const alphaStr = s.weeklyAlpha !== null ? fmtSignedPct(s.weeklyAlpha) : '—';
      const alphaCls = s.weeklyAlpha === null ? 'muted' : s.weeklyAlpha >= 0 ? 'up' : 'down';
      return `
        <tr>
          <td class="cell-primary"><strong>${escHtml(s.platform)}</strong> · ${escHtml(s.name)}</td>
          <td class="num" data-label="${tr(lang, '最新权益', '最新權益', 'Equity')}">${fmtCurrency(s.latestValue)}</td>
          <td class="num ${s.weeklyPnl >= 0 ? 'up' : 'down'}" data-label="${tr(lang, '本周真实变动', '本週真實變動', 'Weekly Change')}">${s.weeklyPnl >= 0 ? '+' : ''}${fmtCurrency(s.weeklyPnl)} (${fmtSignedPct(s.weeklyReturn)})</td>
          <td class="num ${alphaCls}" data-label="${tr(lang, '周超额', '週超額', 'Alpha')}">${alphaStr}</td>
          <td class="num ${s.currentPhaseReturn >= 0 ? 'up' : 'down'}" data-label="${tr(lang, '当期收益', '當期收益', 'Stage Ret.')}">${fmtSignedPct(s.currentPhaseReturn)}</td>
          <td class="num down" data-label="${tr(lang, '阶段回撤', '階段回撤', 'Max DD')}">-${fmtPct(s.currentPhaseMaxDrawdown)}</td>
          <td class="num" data-label="${tr(lang, '去杠杆净值', '去槓桿淨值', 'Notional')}">${s.notionalNavLatest !== null ? fmtNav(s.notionalNavLatest) : '—'}</td>
        </tr>
      `;
    })
    .join('');

  const liabRows = model.liabilities
    .map(
      (r) => `
      <tr>
        <td class="cell-primary"><strong>${escHtml(r.name)}</strong></td>
        <td class="num" data-label="${tr(lang, '年化', '年化', 'Rate')}">${r.fixedRate ? fmtPct(r.fixedRate) : '—'}</td>
        <td class="num" data-label="${tr(lang, '本金', '本金', 'Principal')}">${fmtCurrency(r.principal)}</td>
        <td class="num" data-label="${tr(lang, '周息成本', '週息成本', 'Wk Cost')}">${fmtCurrency(r.weeklyInterestCost)}</td>
        <td class="num" data-label="${tr(lang, '未付应计', '未付應計', 'Unpaid')}">${
          r.unpaidInterest < 0
            ? tr(
                lang,
                `预付 ${fmtCurrency(Math.abs(r.unpaidInterest))}`,
                `預付 ${fmtCurrency(Math.abs(r.unpaidInterest))}`,
                `Prepaid ${fmtCurrency(Math.abs(r.unpaidInterest))}`
              )
            : fmtCurrency(r.unpaidInterest)
        }</td>
      </tr>
    `
    )
    .join('');

  const watchHtml = `
    <div class="watch-row">
      <span class="muted">${tr(lang, '保本负债总额', '保本負債總額', 'Protected Liabilities')}</span>
      <strong class="mono">${fmtCurrency(model.protectedLiabilityTotal)}</strong>
    </div>
    <div class="watch-row">
      <span class="muted">${tr(lang, '风险资产 + 现金储备', '風險資產 + 現金儲備', 'Risk Assets + Cash')}</span>
      <strong class="mono">${fmtCurrency(model.totalRiskValue + model.cashReserveValue)}</strong>
    </div>
    <div class="watch-row">
      <span class="muted">${tr(lang, '负债覆盖倍数', '負債覆蓋倍數', 'Coverage Ratio')}</span>
      <strong class="mono ${(model.liabilityCoverageRatio ?? 0) >= 1.1 ? 'up' : 'down'}">${model.liabilityCoverageRatio !== null ? `${model.liabilityCoverageRatio.toFixed(2)}x` : '—'}</strong>
    </div>
    <div class="watch-row">
      <span class="muted">${tr(lang, '周度固定利息成本', '週度固定利息成本', 'Weekly Interest Burn')}</span>
      <strong class="mono">${fmtCurrency(model.weeklyFixedInterestBurn)}</strong>
    </div>
    ${
      model.citicWatch
        ? `
      <div class="watch-row">
        <span class="muted">${tr(lang, '中信距 65 万分红线', '中信距 65 萬分紅線', 'Citic to ¥650K Split')}</span>
        <strong class="mono">${model.citicWatch.gapToDividend > 0 ? fmtCurrency(model.citicWatch.gapToDividend) : tr(lang, '已触发', '已觸發', 'Reached')}</strong>
      </div>
      <div class="watch-row">
        <span class="muted">${tr(lang, '中信距 45 万预警线', '中信距 45 萬預警線', 'Citic vs ¥450K Alert')}</span>
        <strong class="mono ${model.citicWatch.bufferAboveAlert >= 0 ? 'up' : 'down'}">${model.citicWatch.bufferAboveAlert >= 0 ? '+' : ''}${fmtCurrency(model.citicWatch.bufferAboveAlert)}</strong>
      </div>
    `
        : ''
    }
  `;

  const eventRows =
    model.weeklyEvents.length > 0
      ? model.weeklyEvents
          .slice(0, 8)
          .map(
            (ev) => `
            <tr>
              <td class="mono cell-primary">${escHtml(ev.date)}</td>
              <td data-label="${tr(lang, '类型', '類型', 'Type')}"><span class="tag">${escHtml(ev.category)}</span></td>
              <td data-label="${tr(lang, '对象', '對象', 'Subject')}">${escHtml(ev.subject)}</td>
              <td class="num ${ev.amount >= 0 ? 'up' : 'down'}" data-label="${tr(lang, '金额', '金額', 'Amount')}">${ev.amount >= 0 ? '+' : ''}${fmtCurrency(ev.amount)}</td>
              <td class="muted" data-label="${tr(lang, '备注', '備註', 'Note')}">${escHtml(ev.note || '—')}</td>
            </tr>
          `
          )
          .join('')
      : `<tr><td colspan="5" class="muted">${tr(lang, '本周无新增出入金、利润提取、管理人分成或派息记录', '本週無新增出入金、利潤提取、管理人分成或派息記錄', 'No cash flows, extractions, commissions, or distributions recorded this week.')}</td></tr>`;

  const adminNoteBlock = model.adminNote
    ? `
      <div class="section">
        <div class="section-head">
          <div class="section-title">${tr(lang, '管理人周记与下周关注', '管理人週記與下週關注', 'Manager Notes & Outlook')}</div>
        </div>
        <div class="brief-box">
          ${model.adminNote
            .split(/\n+/)
            .filter((l) => l.trim())
            .map((l) => `<p>${escHtml(l.trim())}</p>`)
            .join('')}
        </div>
      </div>
    `
    : '';

  return `<!DOCTYPE html>
<html lang="${lang === 'zh-hant' ? 'zh-TW' : lang === 'en' ? 'en' : 'zh-CN'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(docTitle)}</title>
  <style>${REPORT_BASE_CSS}</style>
</head>
<body>
  <div class="page">
    <div class="brand-bar"></div>
    <header class="header">
      <div class="brand-left">
        <div class="monogram">KH</div>
        <div>
          <div class="kicker">${tr(lang, 'KAIHAO CAPITAL · 管理人投资周报', 'KAIHAO CAPITAL · 管理人投資週報', 'KAIHAO CAPITAL · WEEKLY MANAGER REPORT')}</div>
          <h1>${tr(lang, '经营与风控周度简报', '經營與風控週度簡報', 'Portfolio & Risk Weekly Briefing')}</h1>
        </div>
      </div>
      <div class="header-right">
        <span class="pill">${tr(lang, '内部管理版 · 双页', '內部管理版 · 雙頁', 'Internal · 2 Pages')}</span>
        <div class="date-meta">${escHtml(model.weekStart)} ~ ${escHtml(model.weekEnd)}</div>
      </div>
    </header>

    <div class="kpi-grid">
      <div class="kpi-card emphasis">
        <div class="kpi-label">${tr(lang, '平台总管理规模', '平台總管理規模', 'Total AUM')}</div>
        <div class="kpi-val">${fmtCurrency(model.totalAum)}</div>
        <div class="kpi-sub">${tr(lang, `风险盘 ${fmtCurrencyCompact(model.totalRiskValue, 'zh')}${model.cashReserveValue > 0 ? ` · 现金备用 ${fmtCurrencyCompact(model.cashReserveValue, 'zh')}` : ''}`, `風險盤 ${fmtCurrencyCompact(model.totalRiskValue, 'zh-hant')}${model.cashReserveValue > 0 ? ` · 現金備用 ${fmtCurrencyCompact(model.cashReserveValue, 'zh-hant')}` : ''}`, `Risk ${fmtCurrencyCompact(model.totalRiskValue, 'en')}${model.cashReserveValue > 0 ? ` · Cash ${fmtCurrencyCompact(model.cashReserveValue, 'en')}` : ''}`)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${tr(lang, '本周真实盈亏', '本週真實盈虧', 'Weekly Real P&L')}</div>
        <div class="kpi-val ${model.weeklyRealPnl >= 0 ? 'up' : 'down'}">${model.weeklyRealPnl >= 0 ? '+' : ''}${fmtCurrency(model.weeklyRealPnl)}</div>
        <div class="kpi-sub ${model.weeklyReturnPct >= 0 ? 'up' : 'down'}">${fmtSignedPct(model.weeklyReturnPct)} · ${tr(lang, '剔除出入金', '剔除出入金', 'CF-Adj.')}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${tr(lang, '负债覆盖倍数', '負債覆蓋倍數', 'Liability Coverage')}</div>
        <div class="kpi-val ${(model.liabilityCoverageRatio ?? 0) >= 1.1 ? 'up' : 'down'}">${model.liabilityCoverageRatio !== null ? `${model.liabilityCoverageRatio.toFixed(2)}x` : '—'}</div>
        <div class="kpi-sub">${tr(lang, `保本负债 ${fmtCurrencyCompact(model.protectedLiabilityTotal, 'zh')}`, `保本負債 ${fmtCurrencyCompact(model.protectedLiabilityTotal, 'zh-hant')}`, `Liab. ${fmtCurrencyCompact(model.protectedLiabilityTotal, 'en')}`)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${tr(lang, '累计留存盈余', '累計留存盈餘', 'Retained Surplus')}</div>
        <div class="kpi-val">${fmtCurrency(model.retainedSurplus)}</div>
        <div class="kpi-sub">${tr(lang, `已提利润 ${fmtCurrencyCompact(model.totalExtractedProfit, 'zh')}`, `已提利潤 ${fmtCurrencyCompact(model.totalExtractedProfit, 'zh-hant')}`, `Extracted ${fmtCurrencyCompact(model.totalExtractedProfit, 'en')}`)}</div>
      </div>
    </div>

    <div class="section">
      <div class="section-head">
        <div class="section-title">${tr(lang, '策略周度表现与基准超额', '策略週度表現與基準超額', 'Strategy Weekly Performance & Alpha')}</div>
        <div class="section-sub">${tr(lang, '超额按同区间对应综合基准计算', '超額按同區間對應綜合基準計算', 'Alpha measured against matched composite benchmark')}</div>
      </div>
      <div class="table-wrap"><table class="resp-table">
        <thead>
          <tr>
            <th>${tr(lang, '策略 / 渠道', '策略 / 渠道', 'Strategy')}</th>
            <th class="num">${tr(lang, '最新权益', '最新權益', 'Equity')}</th>
            <th class="num">${tr(lang, '本周真实变动', '本週真實變動', 'Weekly Change')}</th>
            <th class="num">${tr(lang, '周超额', '週超額', 'Alpha')}</th>
            <th class="num">${tr(lang, '当期收益', '當期收益', 'Stage Ret.')}</th>
            <th class="num">${tr(lang, '阶段回撤', '階段回撤', 'Max DD')}</th>
            <th class="num">${tr(lang, '去杠杆净值', '去槓桿淨值', 'Notional')}</th>
          </tr>
        </thead>
        <tbody>${stratRows}</tbody>
      </table></div>
    </div>

    <div class="two-col">
      <div class="section">
        <div class="section-head">
          <div class="section-title">${tr(lang, '保本投资人负债明细', '保本投資人負債明細', 'Fixed-Protected Liabilities')}</div>
        </div>
        <div class="table-wrap"><table class="resp-table">
          <thead>
            <tr>
              <th>${tr(lang, '投资人', '投資人', 'Investor')}</th>
              <th class="num">${tr(lang, '年化', '年化', 'Rate')}</th>
              <th class="num">${tr(lang, '本金', '本金', 'Principal')}</th>
              <th class="num">${tr(lang, '周息成本', '週息成本', 'Wk Cost')}</th>
              <th class="num">${tr(lang, '未付应计', '未付應計', 'Unpaid')}</th>
            </tr>
          </thead>
          <tbody>${liabRows}</tbody>
        </table></div>
      </div>
      <div class="section">
        <div class="section-head">
          <div class="section-title">${tr(lang, '安全垫与关键阈值', '安全墊與關鍵閾值', 'Cushion & Threshold Watch')}</div>
        </div>
        ${watchHtml}
      </div>
    </div>

    <div class="brief-box">
      ${model.summaryLines.map((line) => `<p>${escHtml(line)}</p>`).join('')}
    </div>

    <footer class="footer">
      <span>${tr(lang, '恺皓资本管理后台周报', '愷皓資本管理後台週報', 'KaiHao Capital Admin Weekly')}</span>
      <span class="mono">${tr(lang, '第 1 / 2 页', '第 1 / 2 頁', 'Page 1 / 2')}</span>
    </footer>
  </div>

  <div class="page page-break">
    <div class="brand-bar"></div>
    <header class="header">
      <div class="brand-left">
        <div class="monogram">KH</div>
        <div>
          <div class="kicker">${tr(lang, 'KAIHAO CAPITAL · 走势与流水复盘', 'KAIHAO CAPITAL · 走勢與流水覆盤', 'KAIHAO CAPITAL · CHARTS & FLOWS')}</div>
          <h1>${tr(lang, '净值对比、逐日盈亏与资金记录', '淨值對比、逐日盈虧與資金記錄', 'NAV Curve, Daily P&L & Cash Flows')}</h1>
        </div>
      </div>
      <div class="header-right">
        <div class="date-meta">${escHtml(model.weekStart)} ~ ${escHtml(model.weekEnd)}</div>
      </div>
    </header>

    <div class="section">
      <div class="section-head">
        <div class="section-title">${escHtml(model.chartTitle)}</div>
        <div class="section-sub">${tr(lang, '近 20 个交易日起点归一', '近 20 個交易日起點歸一', 'Normalized over last 20 trading days')}</div>
      </div>
      ${renderComparisonSvg(model.chartPoints, model.chartPrimaryLabel, model.chartBenchmarkLabel)}
    </div>

    <div class="section">
      <div class="section-head">
        <div class="section-title">${tr(lang, '近 10 个交易日风险盘逐日真实盈亏', '近 10 個交易日風險盤逐日真實盈虧', 'Last 10 Trading Days Daily Real P&L')}</div>
        <div class="section-sub">${tr(lang, '已剔除申赎与出入金影响', '已剔除申贖與出入金影響', 'Cash-flow adjusted daily P&L')}</div>
      </div>
      ${renderDailyPnlBarSvg(model.dailyBars, lang)}
    </div>

    <div class="section">
      <div class="section-head">
        <div class="section-title">${tr(lang, '本周资金流动与分配记录', '本週資金流動與分配記錄', 'Weekly Cash Flows & Distributions')}</div>
        <div class="section-sub">${escHtml(model.weekStart)} ~ ${escHtml(model.weekEnd)}</div>
      </div>
      <div class="table-wrap"><table class="resp-table">
        <thead>
          <tr>
            <th>${tr(lang, '日期', '日期', 'Date')}</th>
            <th>${tr(lang, '类型', '類型', 'Type')}</th>
            <th>${tr(lang, '对象', '對象', 'Subject')}</th>
            <th class="num">${tr(lang, '金额', '金額', 'Amount')}</th>
            <th>${tr(lang, '备注', '備註', 'Note')}</th>
          </tr>
        </thead>
        <tbody>${eventRows}</tbody>
      </table></div>
    </div>

    ${adminNoteBlock}

    <footer class="footer">
      <span>${tr(lang, '完整明细与编辑入口：', '完整明細與編輯入口：', 'Admin console: ')}<a href="${escHtml(model.portalUrl)}">${escHtml(model.portalUrl.replace(/^https?:\/\//, ''))}</a></span>
      <span class="mono">${tr(lang, '第 2 / 2 页 · 生成于', '第 2 / 2 頁 · 產生於', 'Page 2 / 2 · Generated')} ${escHtml(model.generatedAt)}</span>
    </footer>
  </div>
</body>
</html>`;
}

/* ── 7. 微信随附件推送的精简文字摘要（Author Writing DNA 风格） ── */

export function buildWechatDailyDigestText(
  dailyModels: DailyReportModel[],
  weeklyModel?: WeeklyReportModel | null
): string {
  const ref = dailyModels[0];
  const dateStr = weeklyModel?.asOfDate || ref?.asOfDate || new Date().toISOString().slice(0, 10);
  const lines: string[] = [];
  lines.push(`恺皓资本投资日报 (${dateStr})`);

  const agg = dailyModels.find((m) => m.investorRole === 'aggregate' || m.investorRole === 'self');
  if (agg) {
    lines.push(
      `风险盘市值 ${fmtCurrency(agg.totalMarketValue)}，当日真实变动 ${agg.dailyRealPnl >= 0 ? '+' : ''}${fmtCurrency(agg.dailyRealPnl)} (${fmtSignedPct(agg.dailyReturnPct)})`
    );
  }
  const names = dailyModels.map((m) => m.investorName).join('、');
  if (names) {
    lines.push(`本次已生成日报 PDF (${dailyModels.length} 份)：${names}`);
  }
  if (weeklyModel) {
    lines.push(
      `另附管理人投资周报 (${weeklyModel.weekStart} ~ ${weeklyModel.weekEnd})，本周真实变动 ${weeklyModel.weeklyRealPnl >= 0 ? '+' : ''}${fmtCurrency(weeklyModel.weeklyRealPnl)} (${fmtSignedPct(weeklyModel.weeklyReturnPct)})`
    );
  }
  lines.push('网站加密库已同步更新：https://investment.qijunhao.xyz/app.html');
  return lines.join('\n');
}
