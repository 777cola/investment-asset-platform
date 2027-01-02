import {
  isCountedInterestRecord,
  resolveInvestorRole,
  type CashFlowItem,
  type CommissionRecord,
  type InterestRecord,
  type InvestorRole,
  type InvestorV2,
  type NavPoint,
  type PlatformDataV2,
  type PositionLot,
  type ProductPhase,
  type ProductStatus,
  type ProductV2,
  type ProfitRecord,
} from './schema';

export { isCountedInterestRecord } from './schema';

/* ── 日期计算（纯 UTC 日历日，规避夏令时偏移） ── */

export function parseIsoDateUtc(dateStr: string): number {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 0;
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

export function diffDaysUtc(startDate: string, endDate: string): number {
  const a = parseIsoDateUtc(startDate);
  const b = parseIsoDateUtc(endDate);
  if (!a || !b) return 0;
  return Math.round((b - a) / 86_400_000);
}

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/* ── 数值格式化 ── */

export function fmtCurrency(num: number): string {
  if (!Number.isFinite(num)) return '¥0';
  const safe = Math.abs(num) < 1e-6 ? 0 : num;
  return new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency: 'CNY',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function fmtCurrencyExact(num: number): string {
  if (!Number.isFinite(num)) return '¥0.00';
  const safe = Math.abs(num) < 1e-6 ? 0 : num;
  return new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency: 'CNY',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function fmtCurrencyCompact(num: number, lang: 'zh' | 'zh-hant' | 'en' = 'zh'): string {
  if (!Number.isFinite(num)) return '¥0';
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  if (lang === 'en') {
    if (abs >= 1e6) return `${sign}¥${(abs / 1e6).toFixed(2)}M`;
    if (abs >= 1e4) return `${sign}¥${(abs / 1e3).toFixed(1)}K`;
    return fmtCurrency(num);
  }
  const unitYi = lang === 'zh-hant' ? '億' : '亿';
  const unitWan = lang === 'zh-hant' ? '萬' : '万';
  if (abs >= 1e8) return `${sign}¥${(abs / 1e8).toFixed(2)} ${unitYi}`;
  if (abs >= 1e4) return `${sign}¥${(abs / 1e4).toFixed(2)} ${unitWan}`;
  return fmtCurrency(num);
}

export function fmtNav(num: number): string {
  if (!Number.isFinite(num)) return '1.0000';
  return num.toFixed(4);
}

export function fmtShares(num: number): string {
  if (!Number.isFinite(num)) return '0.00';
  return new Intl.NumberFormat('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function fmtPct(num: number): string {
  if (!Number.isFinite(num)) return '0.00%';
  return `${(num * 100).toFixed(2)}%`;
}

export function fmtSignedPct(num: number): string {
  if (!Number.isFinite(num)) return '+0.00%';
  const sign = num >= 0 ? '+' : '';
  return `${sign}${(num * 100).toFixed(2)}%`;
}

/* ── 1. 产品单位净值（Unit NAV）与累计净值（Cumulative NAV）引擎 ── */

export interface ProductNavPoint {
  date: string;
  value: number;
  poolShares: number;
  unitNav: number;
  cumulativeNav: number;
  /** 对外展示净值：常规产品等于 unitNav；含清盘/转出基准本金的策略按 (账户现值 + 累计已转出) / 基准本金 口径计算，避免尾仓缩水放大 TWR */
  displayNav: number;
}

export interface ProductAnalytics {
  productId: string;
  status: ProductStatus;
  isClosed: boolean;
  isWindingDown: boolean;
  totalDeposits: number;
  totalWithdrawals: number;
  netInvested: number;
  basePrincipal: number;
  totalExtractedProfit: number;
  latestValue: number;
  totalValueWithTransferred: number;
  totalPnl: number;
  simpleReturn: number;
  latestValueDate: string | null;
  latestPoolShares: number;
  latestUnitNav: number;
  latestCumulativeNav: number;
  displayUnitNav: number;
  displayReturn: number;
  displayMaxDrawdown: number;
  /** 当前最新运行阶段（无分阶段产品为 null） */
  currentPhase: ProductPhase | null;
  /** 当前新阶段我方投入本金（在途活跃策略优先取阶段 ownerPrincipal，否则取净投入；已清盘或近乎封盘策略为 0） */
  currentPhaseInvested: number;
  /** 当前新阶段相对单位净值（含名义去杠杆序列时优先按名义本金口径） */
  currentPhaseUnitNav: number;
  /** 当前新阶段区间收益率（currentPhaseUnitNav - 1） */
  currentPhaseReturn: number;
  /** 当前最新运行阶段最大回撤（若该阶段含名义去杠杆净值序列，优先按名义本金口径计算） */
  currentPhaseMaxDrawdown: number;
  /** 当前阶段净值与最大回撤是否基于名义去杠杆净值计算 */
  currentPhaseDrawdownIsNotional: boolean;
  twrReturn: number;
  twrReturnWithProfit: number;
  maxDrawdown: number;
  annualizedReturn: number | null;
  navSeries: ProductNavPoint[];
}

export function computeProductAnalytics(
  product: ProductV2,
  profitRecords: ProfitRecord[] = []
): ProductAnalytics {
  const txs = [...(product.transactions || [])].sort((a, b) => a.date.localeCompare(b.date));
  const vh = [...(product.valueHistory || [])].sort((a, b) => a.date.localeCompare(b.date));
  const profits = profitRecords
    .filter((r) => r.productId === product.id)
    .sort((a, b) => a.date.localeCompare(b.date));

  const totalDeposits = txs.filter((t) => t.type === 'deposit').reduce((s, t) => s + t.amount, 0);
  const totalWithdrawals = txs
    .filter((t) => t.type === 'withdrawal')
    .reduce((s, t) => s + t.amount, 0);
  const netInvested = totalDeposits - totalWithdrawals;
  const totalExtractedProfit = profits.reduce((s, r) => s + r.amount, 0);

  // 按日期聚合现金流、估值、利润提取
  const cfByDate = new Map<string, number>();
  for (const t of txs) {
    const signed = t.type === 'deposit' ? t.amount : -t.amount;
    cfByDate.set(t.date, (cfByDate.get(t.date) || 0) + signed);
  }
  const valByDate = new Map<string, number>();
  for (const v of vh) {
    valByDate.set(v.date, v.value);
  }
  const profitByDate = new Map<string, number>();
  for (const r of profits) {
    profitByDate.set(r.date, (profitByDate.get(r.date) || 0) + r.amount);
  }

  const allDates = Array.from(
    new Set([...cfByDate.keys(), ...valByDate.keys(), ...profitByDate.keys()])
  ).sort((a, b) => a.localeCompare(b));

  const firstValDate = vh.length > 0 ? vh[0].date : null;

  let poolShares = 0;
  let currentUnitNav = 1.0;
  let cumExtractedPerShare = 0;
  let hasSeenValuation = false;
  const navSeries: ProductNavPoint[] = [];

  const transitionBase = product.transition?.basePrincipal ?? 0;
  const transitionTranches = product.transition?.tranches || [];
  const calcDisplayNav = (date: string, val: number, unitNav: number): number => {
    if (
      transitionBase > 0 &&
      transitionTranches.length > 0 &&
      (product.phases?.length ?? 0) <= 1
    ) {
      const cumOut = transitionTranches
        .filter((tr) => tr.date <= date)
        .reduce((s, tr) => s + tr.amount, 0);
      return (val + cumOut) / transitionBase;
    }
    return unitNav;
  };

  for (const date of allDates) {
    const cf = cfByDate.get(date) || 0;
    const val = valByDate.get(date);
    const extracted = profitByDate.get(date) || 0;

    // 当日有估值且此前已有持仓份额时，按期货/资管标准日终结算 TWR 核算：
    // 先从当日权益剔除当日出入金得到交易盈亏后的盘前权益 preFlowVal = val - cf，
    // 得出当日复权单位净值 unitNav = preFlowVal / poolShares，再按该净值更新份额 poolShares = val / unitNav。
    if (val !== undefined && hasSeenValuation && poolShares > 0) {
      const preFlowVal = val - cf;
      if (preFlowVal > 0) {
        currentUnitNav = preFlowVal / poolShares;
        poolShares = currentUnitNav > 0 ? val / currentUnitNav : 0;
      } else {
        // 极端保护：若当日大幅追加资金且亏损导致 val <= cf，则退回盘初折算份额；清盘份额归零时保留最后单位净值
        const priceForCf = currentUnitNav > 0 ? currentUnitNav : 1.0;
        poolShares = Math.max(0, poolShares + cf / priceForCf);
        currentUnitNav = poolShares > 0 ? val / poolShares : currentUnitNav;
      }

      if (extracted > 0 && poolShares > 0) {
        cumExtractedPerShare += extracted / poolShares;
      }

      navSeries.push({
        date,
        value: val,
        poolShares,
        unitNav: currentUnitNav,
        cumulativeNav: currentUnitNav + cumExtractedPerShare,
        displayNav: calcDisplayNav(date, val, currentUnitNav),
      });
      continue;
    }

    // 首次有估值点之前（或当日无估值仅有资金流水）
    if (cf !== 0) {
      const priceForCf = !hasSeenValuation || (firstValDate && date <= firstValDate)
        ? 1.0
        : currentUnitNav > 0
          ? currentUnitNav
          : 1.0;
      poolShares = Math.max(0, poolShares + cf / priceForCf);
    }

    // 若产品从未录入过出入金但有估值点，则以首个估值初始化份额（起始净值 = 1.0）
    if (poolShares === 0 && val !== undefined && val > 0 && !hasSeenValuation) {
      poolShares = val;
    }

    if (extracted > 0 && poolShares > 0) {
      cumExtractedPerShare += extracted / poolShares;
    }

    if (val !== undefined) {
      hasSeenValuation = true;
      currentUnitNav = poolShares > 0 ? val / poolShares : currentUnitNav;
      navSeries.push({
        date,
        value: val,
        poolShares,
        unitNav: currentUnitNav,
        cumulativeNav: currentUnitNav + cumExtractedPerShare,
        displayNav: calcDisplayNav(date, val, currentUnitNav),
      });
    }
  }

  const status: ProductStatus = product.status || 'active';
  const isClosed = status === 'closed';
  const isWindingDown = status === 'winding_down';

  const latestPoint = navSeries.length > 0 ? navSeries[navSeries.length - 1] : null;
  const latestValue = latestPoint ? latestPoint.value : isClosed ? 0 : netInvested;
  const latestValueDate = latestPoint ? latestPoint.date : product.closedAt || null;
  const latestUnitNav = latestPoint ? latestPoint.unitNav : 1.0;
  const latestCumulativeNav = latestPoint ? latestPoint.cumulativeNav : 1.0 + cumExtractedPerShare;
  const displayUnitNav = latestPoint ? latestPoint.displayNav : 1.0;
  const displayReturn = displayUnitNav - 1;

  const totalPnl = latestValue + totalWithdrawals - totalDeposits;
  const basePrincipal =
    product.transition?.basePrincipal ??
    (isClosed || isWindingDown
      ? totalDeposits
      : netInvested > 0
        ? netInvested
        : totalDeposits);
  const transferredAmount = product.transition?.amount || 0;
  const totalValueWithTransferred = latestValue + transferredAmount;
  const simpleReturn = basePrincipal > 0 ? totalPnl / basePrincipal : 0;

  // 计算全周期最大回撤（基于单位净值与对外展示净值）
  let peak = 0;
  let maxDrawdown = 0;
  let fullDisplayPeak = 0;
  let fullDisplayMaxDrawdown = 0;
  for (const pt of navSeries) {
    if (pt.unitNav > peak) peak = pt.unitNav;
    if (peak > 0) {
      const dd = (peak - pt.unitNav) / peak;
      if (dd > maxDrawdown) maxDrawdown = dd;
    }
    if (pt.displayNav > fullDisplayPeak) fullDisplayPeak = pt.displayNav;
    if (fullDisplayPeak > 0) {
      const dd2 = (fullDisplayPeak - pt.displayNav) / fullDisplayPeak;
      if (dd2 > fullDisplayMaxDrawdown) fullDisplayMaxDrawdown = dd2;
    }
  }

  // 计算当前最新运行阶段的最大回撤（分阶段策略仅统计当前最新阶段；期货账户若含名义去杠杆净值，按名义本金口径核算）
  const orderedPhases = [...(product.phases || [])].sort((a, b) =>
    (a.startDate || '').localeCompare(b.startDate || '')
  );
  const currentPhase = orderedPhases.length > 0 ? orderedPhases[orderedPhases.length - 1] : null;
  let currentPhaseMaxDrawdown = fullDisplayMaxDrawdown;
  let currentPhaseDrawdownIsNotional = false;
  let currentPhaseUnitNav = displayUnitNav;
  let currentPhaseReturn = displayReturn;

  const computeDdFromValues = (vals: number[]): number => {
    let p = 0;
    let mdd = 0;
    for (const v of vals) {
      if (v > p) p = v;
      if (p > 0) {
        const dd = (p - v) / p;
        if (dd > mdd) mdd = dd;
      }
    }
    return mdd;
  };

  if (currentPhase) {
    const inCurPhase = (d: string) => {
      if (currentPhase.startDate && d < currentPhase.startDate) return false;
      if (currentPhase.endDate && d > currentPhase.endDate) return false;
      return true;
    };
    const notionalInPhase = (product.notionalNavHistory || [])
      .filter((pt) => pt.value > 0 && inCurPhase(pt.date))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (notionalInPhase.length >= 2) {
      currentPhaseMaxDrawdown = computeDdFromValues(notionalInPhase.map((pt) => pt.value));
      currentPhaseDrawdownIsNotional = true;
      currentPhaseUnitNav =
        notionalInPhase[notionalInPhase.length - 1].value / notionalInPhase[0].value;
      currentPhaseReturn = currentPhaseUnitNav - 1;
    } else {
      const phaseNavPts = navSeries.filter((pt) => inCurPhase(pt.date));
      if (phaseNavPts.length >= 2) {
        currentPhaseMaxDrawdown = computeDdFromValues(phaseNavPts.map((pt) => pt.displayNav));
        if (phaseNavPts[0].displayNav > 0) {
          currentPhaseUnitNav =
            phaseNavPts[phaseNavPts.length - 1].displayNav / phaseNavPts[0].displayNav;
          currentPhaseReturn = currentPhaseUnitNav - 1;
        }
      }
    }
  } else {
    const notionalAll = (product.notionalNavHistory || [])
      .filter((pt) => pt.value > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    if (notionalAll.length >= 2) {
      currentPhaseMaxDrawdown = computeDdFromValues(notionalAll.map((pt) => pt.value));
      currentPhaseDrawdownIsNotional = true;
      currentPhaseUnitNav = notionalAll[notionalAll.length - 1].value / notionalAll[0].value;
      currentPhaseReturn = currentPhaseUnitNav - 1;
    }
  }

  // 当前运行阶段投入本金：已清盘或近乎封盘（如东方财富股票）记为 0；主力运行策略优先取当前阶段我方自有本金（如中信阶段三 427,213.98），否则取账户净投入（如中泰 843,001）
  const currentPhaseInvested =
    isClosed || isWindingDown
      ? 0
      : currentPhase?.ownerPrincipal != null
        ? currentPhase.ownerPrincipal
        : Math.max(0, netInvested);

  const displayMaxDrawdown = currentPhaseMaxDrawdown;

  // 年化收益率（样本跨度 >= 30 天时计算）
  let annualizedReturn: number | null = null;
  if (navSeries.length >= 2) {
    const spanDays = diffDaysUtc(navSeries[0].date, navSeries[navSeries.length - 1].date);
    if (spanDays >= 30 && latestUnitNav > 0) {
      annualizedReturn = Math.pow(latestUnitNav / navSeries[0].unitNav, 365 / spanDays) - 1;
    }
  }

  return {
    productId: product.id,
    status,
    isClosed,
    isWindingDown,
    totalDeposits,
    totalWithdrawals,
    netInvested,
    basePrincipal,
    totalExtractedProfit,
    latestValue,
    totalValueWithTransferred,
    totalPnl,
    simpleReturn,
    latestValueDate,
    latestPoolShares: poolShares,
    latestUnitNav,
    latestCumulativeNav,
    displayUnitNav,
    displayReturn,
    displayMaxDrawdown,
    currentPhase,
    currentPhaseInvested,
    currentPhaseUnitNav,
    currentPhaseReturn,
    currentPhaseMaxDrawdown,
    currentPhaseDrawdownIsNotional,
    twrReturn: latestUnitNav - 1,
    twrReturnWithProfit: latestCumulativeNav - 1,
    maxDrawdown,
    annualizedReturn,
    navSeries,
  };
}

/** 查询产品在指定日期（当日或之前最近估值日）的单位净值 */
export function getProductNavAtDate(analytics: ProductAnalytics | undefined, date: string): number {
  if (!analytics || analytics.navSeries.length === 0) return 1.0;
  let nav = 1.0;
  for (const pt of analytics.navSeries) {
    if (pt.date > date) break;
    nav = pt.unitNav;
  }
  return nav > 0 ? nav : 1.0;
}

export interface ProductPhaseAnalytics {
  phaseId: string;
  phase: ProductPhase | null;
  startDate: string | null;
  endDate: string | null;
  spanDays: number;
  startValue: number;
  endValue: number;
  startNav: number;
  endNav: number;
  phaseReturn: number;
  phaseMaxDrawdown: number;
  phaseNotionalReturn: number | null;
  phaseNotionalMaxDrawdown: number | null;
  totalDeposits: number;
  totalWithdrawals: number;
  netCashFlow: number;
  extractedProfit: number;
  managerCommission: number;
  ownerRetained: number;
  retentionRate: number;
  navPoints: ProductNavPoint[];
  transactions: CashFlowItem[];
  profitEntries: ProfitRecord[];
  commissionEntries: CommissionRecord[];
}

/** 计算单个产品在全部周期或指定阶段内的完整业绩、出入金、提取利润、管理人分成与我方留存 */
export function computeProductPhaseAnalytics(
  product: ProductV2,
  analytics: ProductAnalytics,
  profitRecords: ProfitRecord[] = [],
  commissionRecords: CommissionRecord[] = [],
  phaseId = 'all'
): ProductPhaseAnalytics {
  const phase =
    phaseId !== 'all' ? product.phases.find((ph) => ph.id === phaseId) || null : null;

  const inRange = (date: string) => {
    if (!phase) return true;
    if (phase.startDate && date < phase.startDate) return false;
    if (phase.endDate && date > phase.endDate) return false;
    return true;
  };

  const navPoints = analytics.navSeries.filter((pt) => inRange(pt.date));
  const transactions = [...(product.transactions || [])]
    .filter((tx) => inRange(tx.date))
    .sort((a, b) => a.date.localeCompare(b.date));

  const prodProfits = profitRecords
    .filter((r) => r.productId === product.id)
    .sort((a, b) => a.date.localeCompare(b.date));
  const profitEntries = phase
    ? prodProfits.filter((r) => (r.phaseId ? r.phaseId === phase.id : inRange(r.date)))
    : prodProfits;

  const prodComms = commissionRecords
    .filter((r) =>
      r.productId
        ? r.productId === product.id
        : product.id === 'NEW-1776613360355'
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const commissionEntries = phase
    ? prodComms.filter((r) => (r.phaseId ? r.phaseId === phase.id : inRange(r.date)))
    : prodComms;

  const firstPt = navPoints[0] || null;
  const lastPt = navPoints[navPoints.length - 1] || null;

  const startDate = phase?.startDate || firstPt?.date || null;
  const endDate = lastPt?.date || phase?.endDate || null;
  const spanDays = startDate && endDate ? Math.max(0, diffDaysUtc(startDate, endDate)) : 0;

  const startValue = firstPt?.value ?? 0;
  const endValue = lastPt?.value ?? analytics.latestValue;
  const startNav = firstPt?.displayNav ?? 1.0;
  const endNav = lastPt?.displayNav ?? analytics.displayUnitNav;
  const phaseReturn = startNav > 0 ? endNav / startNav - 1 : 0;

  let peak = 0;
  let phaseMaxDrawdown = 0;
  for (const pt of navPoints) {
    if (pt.displayNav > peak) peak = pt.displayNav;
    if (peak > 0) {
      const dd = (peak - pt.displayNav) / peak;
      if (dd > phaseMaxDrawdown) phaseMaxDrawdown = dd;
    }
  }

  // 若该阶段包含去杠杆名义本金净值序列，同步计算名义收益与名义最大回撤
  const notionalPts = (product.notionalNavHistory || [])
    .filter((pt) => pt.value > 0 && inRange(pt.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  let phaseNotionalReturn: number | null = null;
  let phaseNotionalMaxDrawdown: number | null = null;
  if (notionalPts.length >= 2) {
    phaseNotionalReturn = notionalPts[notionalPts.length - 1].value / notionalPts[0].value - 1;
    let nPeak = 0;
    let nMdd = 0;
    for (const pt of notionalPts) {
      if (pt.value > nPeak) nPeak = pt.value;
      if (nPeak > 0) {
        const dd = (nPeak - pt.value) / nPeak;
        if (dd > nMdd) nMdd = dd;
      }
    }
    phaseNotionalMaxDrawdown = nMdd;
  }

  const totalDeposits = transactions
    .filter((t) => t.type === 'deposit')
    .reduce((s, t) => s + t.amount, 0);
  const totalWithdrawals = transactions
    .filter((t) => t.type === 'withdrawal')
    .reduce((s, t) => s + t.amount, 0);
  const netCashFlow = totalDeposits - totalWithdrawals;

  const extractedProfit = profitEntries.reduce((s, r) => s + r.amount, 0);
  const managerCommission = commissionEntries.reduce((s, r) => s + r.amount, 0);
  const ownerRetained = extractedProfit - managerCommission;
  const retentionRate = extractedProfit > 0 ? ownerRetained / extractedProfit : 0;

  return {
    phaseId: phase ? phase.id : 'all',
    phase,
    startDate,
    endDate,
    spanDays,
    startValue,
    endValue,
    startNav,
    endNav,
    phaseReturn,
    phaseMaxDrawdown,
    phaseNotionalReturn,
    phaseNotionalMaxDrawdown,
    totalDeposits,
    totalWithdrawals,
    netCashFlow,
    extractedProfit,
    managerCommission,
    ownerRetained,
    retentionRate,
    navPoints,
    transactions,
    profitEntries,
    commissionEntries,
  };
}

export interface PriorPhaseDividendDetail {
  phaseId: string;
  label: string;
  labelHant?: string;
  labelEn?: string;
  extractedProfit: number;
  managerCommission: number;
  ownerRetained: number;
}

export interface ProductStageBreakdown {
  productId: string;
  currentPhaseId: string;
  currentPhaseLabel: string;
  currentInvested: number;
  currentValuation: number;
  currentDirectPnl: number;
  currentExtracted: number;
  currentCommission: number;
  currentRetained: number;
  currentCombinedValue: number;
  currentCombinedPnl: number;
  currentCombinedReturn: number;
  hasPriorPhaseHistory: boolean;
  priorSpanLabel: string;
  priorPeakPrincipal: number;
  priorAccountEndValue: number;
  priorAccountLoss: number;
  priorAccountLossRate: number;
  priorExtracted: number;
  priorCommission: number;
  priorRetained: number;
  priorNetPnlWithDiv: number;
  priorNetReturnWithDiv: number;
  priorPhaseDetails: PriorPhaseDividendDetail[];
  allCycleExtracted: number;
  allCycleCommission: number;
  allCycleRetained: number;
  allCycleTotalValue: number;
  allCycleNetPnl: number;
  allCycleNetReturn: number;
}

/**
 * 拆解多阶段策略的「当期在途 + 当期已落袋」与「前序阶段本金回撤 + 中途分红 + 全周期加总」
 * 确保如中信期货阶段三（43万 -> 42.89万 + 当期落袋 6万）与前序阶段（150万 -> 42.72万 + 中途分红 20.67万）账目完全贯通。
 */
export function computeProductStageBreakdown(
  product: ProductV2,
  analytics: ProductAnalytics,
  profitRecords: ProfitRecord[] = [],
  commissionRecords: CommissionRecord[] = [],
  scale = 1
): ProductStageBreakdown {
  const ratio = Math.max(0, Math.min(1, scale));
  const orderedPhases = [...(product.phases || [])].sort((a, b) =>
    (a.startDate || '').localeCompare(b.startDate || '')
  );
  const curPhase = analytics.currentPhase || orderedPhases[orderedPhases.length - 1] || null;
  const curPhaseId = curPhase?.id || 'all';

  const curStats = computeProductPhaseAnalytics(
    product,
    analytics,
    profitRecords,
    commissionRecords,
    curPhaseId
  );

  const currentInvested = analytics.currentPhaseInvested * ratio;
  const currentValuation = analytics.latestValue * ratio;
  const currentDirectPnl = currentValuation - currentInvested;
  const currentExtracted = curStats.extractedProfit * ratio;
  const currentCommission = curStats.managerCommission * ratio;
  const currentRetained = curStats.ownerRetained * ratio;
  const currentCombinedValue = currentValuation + currentRetained;
  const currentCombinedPnl = currentCombinedValue - currentInvested;
  const currentCombinedReturn = currentInvested > 0 ? currentCombinedPnl / currentInvested : 0;

  const priorPhases = curPhase ? orderedPhases.filter((ph) => ph.id !== curPhase.id) : [];
  const priorPhaseDetails: PriorPhaseDividendDetail[] = priorPhases.map((ph) => {
    const st = computeProductPhaseAnalytics(
      product,
      analytics,
      profitRecords,
      commissionRecords,
      ph.id
    );
    return {
      phaseId: ph.id,
      label: ph.label,
      labelHant: ph.labelHant,
      labelEn: ph.labelEn,
      extractedProfit: st.extractedProfit * ratio,
      managerCommission: st.managerCommission * ratio,
      ownerRetained: st.ownerRetained * ratio,
    };
  });

  const priorPeakPrincipal =
    priorPhases.reduce((mx, ph) => Math.max(mx, ph.ownerPrincipal ?? 0), 0) * ratio;
  const priorAccountEndValue =
    curPhase?.ownerPrincipal != null ? curPhase.ownerPrincipal * ratio : currentInvested;
  const priorAccountLoss = priorAccountEndValue - priorPeakPrincipal;
  const priorAccountLossRate = priorPeakPrincipal > 0 ? priorAccountLoss / priorPeakPrincipal : 0;
  const priorExtracted = priorPhaseDetails.reduce((s, d) => s + d.extractedProfit, 0);
  const priorCommission = priorPhaseDetails.reduce((s, d) => s + d.managerCommission, 0);
  const priorRetained = priorPhaseDetails.reduce((s, d) => s + d.ownerRetained, 0);
  const priorNetPnlWithDiv = priorAccountEndValue + priorRetained - priorPeakPrincipal;
  const priorNetReturnWithDiv =
    priorPeakPrincipal > 0 ? priorNetPnlWithDiv / priorPeakPrincipal : 0;

  const hasPriorPhaseHistory =
    priorPhases.length > 0 &&
    priorPeakPrincipal > 0 &&
    (priorRetained > 0 || curPhase?.ownerPrincipal != null);

  const firstPriorStart = priorPhases[0]?.startDate || '';
  const lastPriorEnd = priorPhases[priorPhases.length - 1]?.endDate || '';
  const priorSpanLabel =
    firstPriorStart && lastPriorEnd ? `${firstPriorStart} ~ ${lastPriorEnd}` : '';

  const allCycleExtracted = priorExtracted + currentExtracted;
  const allCycleCommission = priorCommission + currentCommission;
  const allCycleRetained = priorRetained + currentRetained;
  const effectiveLatestValue =
    analytics.isClosed && product.transition?.amount
      ? product.transition.amount * ratio
      : currentValuation;
  const allCycleTotalValue = effectiveLatestValue + allCycleRetained;
  const allBase = priorPeakPrincipal > 0 ? priorPeakPrincipal : currentInvested;
  const allCycleNetPnl = allCycleTotalValue - allBase;
  const allCycleNetReturn = allBase > 0 ? allCycleNetPnl / allBase : 0;

  return {
    productId: product.id,
    currentPhaseId: curPhaseId,
    currentPhaseLabel: curPhase?.label || '',
    currentInvested,
    currentValuation,
    currentDirectPnl,
    currentExtracted,
    currentCommission,
    currentRetained,
    currentCombinedValue,
    currentCombinedPnl,
    currentCombinedReturn,
    hasPriorPhaseHistory,
    priorSpanLabel,
    priorPeakPrincipal,
    priorAccountEndValue,
    priorAccountLoss,
    priorAccountLossRate,
    priorExtracted,
    priorCommission,
    priorRetained,
    priorNetPnlWithDiv,
    priorNetReturnWithDiv,
    priorPhaseDetails,
    allCycleExtracted,
    allCycleCommission,
    allCycleRetained,
    allCycleTotalValue,
    allCycleNetPnl,
    allCycleNetReturn,
  };
}

/* ── 2. 分段积数按日计息引擎（Fixed Interest Segmented Daily Accrual） ── */

export interface InterestSegment {
  startDate: string;
  endDate: string;
  days: number;
  principal: number;
  rate: number;
  interest: number;
}

export interface SegmentedInterestSummary {
  fixedRate: number | null;
  asOfDate: string;
  effectiveStartDate: string | null;
  totalAccrued: number;
  totalPaid: number;
  unpaidBalance: number;
  totalDays: number;
  segments: InterestSegment[];
}

/**
 * 分段按日计息：
 * 将投资者的所有出入金按日期排序并合并同日流水，计算每个区间 [d_k, d_{k+1}) 的实际在途本金余额，
 * 区间利息 = max(0, 区间本金) × 年利率 × 区间天数 / basisDays。
 * 彻底修复旧版用「当前总本金 × 从建仓日至今全时段」导致加仓被回溯计息的问题。
 */
export function computeSegmentedInterest(
  fundFlow: CashFlowItem[],
  fixedRate: number | null,
  interestRecords: InterestRecord[],
  asOfDate: string,
  basisDays = 365
): SegmentedInterestSummary {
  const countedInterest = interestRecords.filter(isCountedInterestRecord);
  const totalPaid = countedInterest.reduce((s, r) => s + (r.amount || 0), 0);

  if (fixedRate == null || fixedRate <= 0 || !fundFlow.length) {
    return {
      fixedRate,
      asOfDate,
      effectiveStartDate: null,
      totalAccrued: 0,
      totalPaid,
      unpaidBalance: totalPaid === 0 ? 0 : -totalPaid,
      totalDays: 0,
      segments: [],
    };
  }

  // 过滤截止日之前的流水，合并同一天净变动
  const dailyDelta = new Map<string, number>();
  for (const f of fundFlow) {
    if (!f.date || f.date > asOfDate) continue;
    const delta = f.type === 'deposit' ? f.amount : -f.amount;
    dailyDelta.set(f.date, (dailyDelta.get(f.date) || 0) + delta);
  }

  const dates = Array.from(dailyDelta.keys()).sort((a, b) => a.localeCompare(b));
  if (dates.length === 0) {
    return {
      fixedRate,
      asOfDate,
      effectiveStartDate: null,
      totalAccrued: 0,
      totalPaid,
      unpaidBalance: totalPaid === 0 ? 0 : -totalPaid,
      totalDays: 0,
      segments: [],
    };
  }

  const segments: InterestSegment[] = [];
  let runningPrincipal = 0;
  let totalAccrued = 0;

  for (let i = 0; i < dates.length; i++) {
    const start = dates[i];
    runningPrincipal += dailyDelta.get(start) || 0;
    const end = i + 1 < dates.length ? dates[i + 1] : asOfDate;
    const days = Math.max(0, diffDaysUtc(start, end));
    const effectivePrincipal = Math.max(0, runningPrincipal);
    if (days > 0) {
      const interest = (effectivePrincipal * fixedRate * days) / basisDays;
      totalAccrued += interest;
      segments.push({
        startDate: start,
        endDate: end,
        days,
        principal: effectivePrincipal,
        rate: fixedRate,
        interest,
      });
    }
  }

  const totalDays = Math.max(0, diffDaysUtc(dates[0], asOfDate));

  return {
    fixedRate,
    asOfDate,
    effectiveStartDate: dates[0],
    totalAccrued,
    totalPaid,
    unpaidBalance: totalAccrued - totalPaid,
    totalDays,
    segments,
  };
}

export interface FixedInterestTimelinePoint {
  date: string;
  principal: number;
  accrued: number;
  paid: number;
  unpaid: number;
  totalEquity: number;
  isForecast: boolean;
}

function addMonthsIso(dateStr: string, months: number): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1 + months, parts[2]));
  return dt.toISOString().slice(0, 10);
}

/**
 * 构建保本固息投资人的按月+事件时间轴（含实盘累计应计/已发利息与未来 12 个月预期增长轨迹）
 */
export function buildFixedInterestTimeline(
  fundFlow: CashFlowItem[],
  fixedRate: number | null,
  interestRecords: InterestRecord[],
  asOfDate: string,
  forecastMonths = 12,
  basisDays = 365
): FixedInterestTimelinePoint[] {
  if (fixedRate == null || fixedRate <= 0 || !fundFlow.length) return [];

  const sortedFlows = [...fundFlow]
    .filter((f) => f.date && f.date <= asOfDate)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (sortedFlows.length === 0) return [];

  const countedInterest = interestRecords.filter(isCountedInterestRecord);
  const startDate = sortedFlows[0].date;
  const dateSet = new Set<string>([startDate, asOfDate]);

  for (const f of sortedFlows) dateSet.add(f.date);
  for (const r of countedInterest) {
    if (r.date && r.date >= startDate && r.date <= asOfDate) {
      dateSet.add(r.date);
    }
  }

  // 每月补采样点，保证平滑折线与坐标刻度清晰
  const [sy, sm] = startDate.split('-').map(Number);
  const [ey, em] = asOfDate.split('-').map(Number);
  let y = sy;
  let m = sm;
  while (y < ey || (y === ey && m <= em)) {
    const monthEnd = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    if (monthEnd > startDate && monthEnd < asOfDate) {
      dateSet.add(monthEnd);
    }
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }

  const histDates = Array.from(dateSet).sort((a, b) => a.localeCompare(b));
  const points: FixedInterestTimelinePoint[] = [];

  for (const d of histDates) {
    const seg = computeSegmentedInterest(sortedFlows, fixedRate, [], d, basisDays);
    const principal = Math.max(
      0,
      sortedFlows
        .filter((f) => f.date <= d)
        .reduce((s, f) => s + (f.type === 'deposit' ? f.amount : -f.amount), 0)
    );
    const paid = countedInterest
      .filter((r) => r.date && r.date <= d)
      .reduce((s, r) => s + (r.amount || 0), 0);
    points.push({
      date: d,
      principal,
      accrued: Number(seg.totalAccrued.toFixed(2)),
      paid: Number(paid.toFixed(2)),
      unpaid: Number((seg.totalAccrued - paid).toFixed(2)),
      totalEquity: Number((principal + seg.totalAccrued).toFixed(2)),
      isForecast: false,
    });
  }

  const last = points.at(-1);
  if (last && forecastMonths > 0 && last.principal > 0) {
    for (let i = 1; i <= forecastMonths; i++) {
      const fDate = addMonthsIso(asOfDate, i);
      const extraDays = Math.max(0, diffDaysUtc(asOfDate, fDate));
      const extraInterest = (last.principal * fixedRate * extraDays) / basisDays;
      const accrued = Number((last.accrued + extraInterest).toFixed(2));
      points.push({
        date: fDate,
        principal: last.principal,
        accrued,
        paid: last.paid,
        unpaid: Number((accrued - last.paid).toFixed(2)),
        totalEquity: Number((last.principal + accrued).toFixed(2)),
        isForecast: true,
      });
    }
  }

  return points;
}

/* ── 3. 投资者持仓份额与组合估值引擎 ── */

export interface InvestorPositionSummary {
  productId: string;
  productName: string;
  platform: string;
  category: ProductV2['category'];
  status: ProductStatus;
  isClosed: boolean;
  shares: number;
  avgCostNav: number;
  costBasis: number;
  totalSubscribedCost: number;
  totalRedeemedAmount: number;
  latestUnitNav: number;
  latestCumulativeNav: number;
  marketValue: number;
  unrealizedPnl: number;
  realizedPnl: number;
  totalPnl: number;
  returnRate: number;
  totalReturnRate: number;
  weight: number;
  latestValueDate: string | null;
}

export interface InvestorAnalytics {
  investorId: string;
  investorRole: InvestorRole;
  isPrincipalProtected: boolean;
  totalDeposits: number;
  totalWithdrawals: number;
  netInvested: number;
  activeCostBasis: number;
  unallocatedCash: number;
  totalMarketValue: number;
  totalRealizedPnl: number;
  totalUnrealizedPnl: number;
  totalPnl: number;
  returnRate: number;
  protectedTotalEquity: number;
  protectedUnpaidEquity: number;
  bestPosition: InvestorPositionSummary | null;
  positions: InvestorPositionSummary[];
  activePositions: InvestorPositionSummary[];
  closedPositions: InvestorPositionSummary[];
  interest: SegmentedInterestSummary;
  investmentDays: number;
  latestUpdateDate: string | null;
}

export function computeInvestorAnalytics(
  investor: InvestorV2,
  products: ProductV2[],
  interestRecords: InterestRecord[],
  profitRecords: ProfitRecord[] = [],
  asOfDate?: string
): InvestorAnalytics {
  const effectiveAsOf = asOfDate || investor.lastReview || todayIso();
  const productMap = new Map(products.map((p) => [p.id, p]));
  const analyticsMap = new Map(
    products.map((p) => [p.id, computeProductAnalytics(p, profitRecords)])
  );

  // 出入金净投入
  const flows = investor.fundFlow || [];
  const totalDeposits = flows.filter((f) => f.type === 'deposit').reduce((s, f) => s + f.amount, 0);
  const totalWithdrawals = flows
    .filter((f) => f.type === 'withdrawal')
    .reduce((s, f) => s + f.amount, 0);
  const netInvested = totalDeposits - totalWithdrawals;

  // 按产品聚合份额流水（移动加权平均成本法）
  const lotsByProduct = new Map<string, PositionLot[]>();
  for (const lot of investor.positionLots || []) {
    const arr = lotsByProduct.get(lot.productId) || [];
    arr.push(lot);
    lotsByProduct.set(lot.productId, arr);
  }

  const rawPositions: Omit<InvestorPositionSummary, 'weight'>[] = [];
  let totalMarketValue = 0;
  let activeCostBasis = 0;
  let totalRealizedPnl = 0;
  let latestUpdateDate: string | null = null;

  for (const [productId, lots] of lotsByProduct.entries()) {
    const product = productMap.get(productId);
    const pa = analyticsMap.get(productId);
    const sortedLots = [...lots].sort((a, b) => a.date.localeCompare(b.date));

    let shares = 0;
    let costBasis = 0;
    let totalSubscribedCost = 0;
    let totalRedeemedAmount = 0;
    let realizedPnl = 0;

    for (const lot of sortedLots) {
      if (lot.type === 'subscribe') {
        shares += lot.shares;
        costBasis += lot.amount;
        totalSubscribedCost += lot.amount;
      } else {
        const redeemShares = Math.min(shares, lot.shares);
        const avgCost = shares > 0 ? costBasis / shares : 0;
        const removedCost = redeemShares * avgCost;
        realizedPnl += lot.amount - removedCost;
        totalRedeemedAmount += lot.amount;
        shares -= redeemShares;
        costBasis -= removedCost;
      }
    }

    if (shares <= 1e-6 && Math.abs(realizedPnl) < 1e-2) continue;
    if (shares <= 1e-6) {
      shares = 0;
      costBasis = 0;
    }

    const status: ProductStatus = product?.status || (shares <= 1e-6 ? 'closed' : 'active');
    const isClosed = shares <= 1e-6 || status === 'closed';
    const latestUnitNav = pa ? pa.latestUnitNav : 1.0;
    const latestCumulativeNav = pa ? pa.latestCumulativeNav : 1.0;
    const marketValue = isClosed ? 0 : shares * latestUnitNav;
    const unrealizedPnl = marketValue - costBasis;
    const totalPnl = unrealizedPnl + realizedPnl;
    const returnRate =
      !isClosed && costBasis > 0
        ? unrealizedPnl / costBasis
        : totalSubscribedCost > 0
          ? realizedPnl / totalSubscribedCost
          : 0;
    const totalReturnRate = totalSubscribedCost > 0 ? totalPnl / totalSubscribedCost : returnRate;

    totalMarketValue += marketValue;
    activeCostBasis += costBasis;
    totalRealizedPnl += realizedPnl;

    if (pa?.latestValueDate && (!latestUpdateDate || pa.latestValueDate > latestUpdateDate)) {
      latestUpdateDate = pa.latestValueDate;
    }

    rawPositions.push({
      productId,
      productName: product?.name || productId,
      platform: product?.platform || '',
      category: product?.category || 'other',
      status,
      isClosed,
      shares,
      avgCostNav: shares > 0 ? costBasis / shares : 1.0,
      costBasis,
      totalSubscribedCost,
      totalRedeemedAmount,
      latestUnitNav,
      latestCumulativeNav,
      marketValue,
      unrealizedPnl,
      realizedPnl,
      totalPnl,
      returnRate,
      totalReturnRate,
      latestValueDate: pa?.latestValueDate || null,
    });
  }

  const unallocatedCash = Math.max(0, netInvested + totalRealizedPnl - activeCostBasis);
  const weightDenom = totalMarketValue > 0 ? totalMarketValue : activeCostBasis;
  const positions: InvestorPositionSummary[] = rawPositions
    .map((p) => ({
      ...p,
      weight: !p.isClosed && weightDenom > 0 ? (p.marketValue / weightDenom) * 100 : 0,
    }))
    .sort((a, b) => {
      if (a.isClosed !== b.isClosed) return a.isClosed ? 1 : -1;
      return b.marketValue - a.marketValue;
    });

  const activePositions = positions.filter((p) => !p.isClosed && p.shares > 1e-6);
  const closedPositions = positions.filter((p) => p.isClosed || p.shares <= 1e-6);

  const bestPosition =
    activePositions.length > 0
      ? activePositions.reduce(
          (best, cur) => (cur.returnRate > best.returnRate ? cur : best),
          activePositions[0]
        )
      : null;

  const totalUnrealizedPnl = totalMarketValue - activeCostBasis;
  const totalPnl = totalUnrealizedPnl + totalRealizedPnl;
  const denom = Math.max(netInvested, activeCostBasis);
  const returnRate = denom > 0 ? totalPnl / denom : 0;

  const invInterest = interestRecords.filter((r) => r.investorId === investor.id);
  const interest = computeSegmentedInterest(flows, investor.fixedRate, invInterest, effectiveAsOf);

  const investorRole = resolveInvestorRole(investor);
  const isPrincipalProtected =
    !investor.demo &&
    (investor.principalProtected ?? (investor.fixedRate != null && investor.fixedRate > 0));
  const protectedTotalEquity = netInvested + interest.totalAccrued;
  const protectedUnpaidEquity = netInvested + Math.max(0, interest.unpaidBalance);

  const startDate = interest.effectiveStartDate || investor.joinedAt;
  const investmentDays = startDate ? Math.max(0, diffDaysUtc(startDate, effectiveAsOf)) : 0;

  return {
    investorId: investor.id,
    investorRole,
    isPrincipalProtected,
    totalDeposits,
    totalWithdrawals,
    netInvested,
    activeCostBasis,
    unallocatedCash,
    totalMarketValue,
    totalRealizedPnl,
    totalUnrealizedPnl,
    totalPnl,
    returnRate,
    protectedTotalEquity,
    protectedUnpaidEquity,
    bestPosition,
    positions,
    activePositions,
    closedPositions,
    interest,
    investmentDays,
    latestUpdateDate: latestUpdateDate || investor.lastReview || null,
  };
}

/** 构建投资者组合的每日相对净值曲线（基于实际持有份额 × 各产品每日单位净值） */
export function buildInvestorPortfolioCurve(
  investor: InvestorV2,
  products: ProductV2[],
  profitRecords: ProfitRecord[] = []
): NavPoint[] {
  const lots = [...(investor.positionLots || [])].sort((a, b) => a.date.localeCompare(b.date));
  if (lots.length === 0) return [];

  const heldProductIds = Array.from(new Set(lots.map((l) => l.productId)));
  const analyticsMap = new Map<string, ProductAnalytics>();
  const dateSet = new Set<string>();

  for (const pid of heldProductIds) {
    const prod = products.find((p) => p.id === pid);
    if (!prod) continue;
    const pa = computeProductAnalytics(prod, profitRecords);
    analyticsMap.set(pid, pa);
    for (const pt of pa.navSeries) {
      dateSet.add(pt.date);
    }
  }

  const earliestLotDate = lots[0].date;
  const dates = Array.from(dateSet)
    .filter((d) => d >= earliestLotDate)
    .sort((a, b) => a.localeCompare(b));

  if (dates.length === 0) return [];

  // 用标准时间加权份额法（TWR）计算组合净值：
  // 每日先按当日各产品单位净值对既有持仓估值（得出申赎前净值），再按该净值处理当日申赎份额。
  let portfolioShares = 0;
  let currentPortfolioNav = 1.0;
  let lotCursor = 0;
  const heldShares = new Map<string, number>();
  const curve: NavPoint[] = [];

  for (const date of dates) {
    // 1) 若已有持仓，先按当日各产品净值更新组合净值（剔除当日申赎影响）
    if (portfolioShares > 0) {
      let preFlowMv = 0;
      for (const [pid, sh] of heldShares.entries()) {
        if (sh <= 0) continue;
        preFlowMv += sh * getProductNavAtDate(analyticsMap.get(pid), date);
      }
      currentPortfolioNav = preFlowMv / portfolioShares;
    }

    // 2) 再处理当日及之前发生的申赎流水，按当前组合净值折算组合份额
    let hadFlowOnDate = false;
    while (lotCursor < lots.length && lots[lotCursor].date <= date) {
      const lot = lots[lotCursor];
      const prev = heldShares.get(lot.productId) || 0;
      const navForFlow = currentPortfolioNav > 0 ? currentPortfolioNav : 1.0;
      if (lot.type === 'subscribe') {
        heldShares.set(lot.productId, prev + lot.shares);
        portfolioShares += lot.amount / navForFlow;
      } else {
        heldShares.set(lot.productId, Math.max(0, prev - lot.shares));
        portfolioShares = Math.max(0, portfolioShares - lot.amount / navForFlow);
      }
      hadFlowOnDate = true;
      lotCursor++;
    }

    if (portfolioShares <= 0) continue;

    // 3) 若当日首次建仓（之前无持仓），按当日建仓后持仓计算初始点
    if (hadFlowOnDate && curve.length === 0) {
      let postFlowMv = 0;
      for (const [pid, sh] of heldShares.entries()) {
        if (sh <= 0) continue;
        postFlowMv += sh * getProductNavAtDate(analyticsMap.get(pid), date);
      }
      currentPortfolioNav = postFlowMv / portfolioShares;
    }

    curve.push({ date, value: Number(currentPortfolioNav.toFixed(6)) });
  }

  return curve;
}

/* ── 4. 平台总览与利润瀑布 ── */

export interface InvestorLiabilityRow {
  investorId: string;
  name: string;
  role: InvestorRole;
  netPrincipal: number;
  fixedRate: number | null;
  accruedInterest: number;
  paidInterest: number;
  unpaidInterest: number;
  totalClaim: number;
}

export interface CurrentStageItem {
  productId: string;
  name: string;
  platform: string;
  phaseId: string;
  phaseLabel: string;
  invested: number;
  latestValue: number;
  retainedProfit: number;
  stagePnl: number;
  stageReturn: number;
  unitNav: number;
  unitNavReturn: number;
  isNotional: boolean;
  maxDrawdown: number;
}

export interface CurrentStageSummary {
  totalInvested: number;
  totalValuation: number;
  totalRetainedProfit: number;
  directMarketPnl: number;
  totalStagePnl: number;
  totalStageReturn: number;
  legacyTailValue: number;
  items: CurrentStageItem[];
}

export interface PlatformSummary {
  riskProductCount: number;
  closedProductCount: number;
  realInvestorCount: number;
  totalRiskInvested: number;
  totalRiskValue: number;
  totalRiskProfit: number;
  totalRiskReturnRate: number;
  closedRealizedPnl: number;
  totalCombinedPnl: number;
  cashReserveValue: number;
  totalAum: number;
  totalExtractedProfit: number;
  totalCommissionPaid: number;
  totalInterestPaid: number;
  retainedSurplus: number;
  retentionRate: number;
  protectedPrincipalTotal: number;
  managerOwnPrincipal: number;
  totalContributorPrincipal: number;
  totalAccruedFixedInterest: number;
  totalPaidFixedInterest: number;
  totalUnpaidFixedInterest: number;
  totalProtectedLiability: number;
  investorLiabilities: InvestorLiabilityRow[];
  currentStage: CurrentStageSummary;
}

export function visibleRealProducts(products: ProductV2[]): ProductV2[] {
  return products.filter((p) => !p.demo);
}

export function computePlatformSummary(data: PlatformDataV2): PlatformSummary {
  const realProducts = visibleRealProducts(data.products);
  const realInvestors = data.investors.filter((i) => !i.demo);

  let totalRiskInvested = 0;
  let totalRiskValue = 0;
  let cashReserveValue = 0;
  let riskProductCount = 0;
  let closedProductCount = 0;
  let closedRealizedPnl = 0;
  let legacyTailValue = 0;
  const currentStageItems: CurrentStageItem[] = [];

  for (const p of realProducts) {
    const pa = computeProductAnalytics(p, data.profitRecords);
    if (p.excludeFromRiskTotal || p.category === 'cash') {
      cashReserveValue += pa.latestValue;
    } else if (pa.isClosed) {
      closedProductCount++;
      closedRealizedPnl += pa.totalPnl;
    } else {
      riskProductCount++;
      totalRiskInvested += pa.netInvested;
      totalRiskValue += pa.latestValue;
      if (pa.isWindingDown) {
        legacyTailValue += pa.latestValue;
      } else {
        const curPhaseId = pa.currentPhase?.id || 'all';
        const phaseStats = computeProductPhaseAnalytics(
          p,
          pa,
          data.profitRecords,
          data.commissionRecords,
          curPhaseId
        );
        const invested = pa.currentPhaseInvested;
        const retained = phaseStats.ownerRetained;
        const stagePnl = pa.latestValue + retained - invested;
        currentStageItems.push({
          productId: p.id,
          name: p.name,
          platform: p.platform,
          phaseId: curPhaseId,
          phaseLabel: pa.currentPhase?.label || '',
          invested,
          latestValue: pa.latestValue,
          retainedProfit: retained,
          stagePnl,
          stageReturn: invested > 0 ? stagePnl / invested : 0,
          unitNav: pa.currentPhaseUnitNav,
          unitNavReturn: pa.currentPhaseReturn,
          isNotional: pa.currentPhaseDrawdownIsNotional,
          maxDrawdown: pa.currentPhaseMaxDrawdown,
        });
      }
    }
  }

  const stageInvested = currentStageItems.reduce((s, item) => s + item.invested, 0);
  const stageValuation = currentStageItems.reduce((s, item) => s + item.latestValue, 0);
  const stageRetained = currentStageItems.reduce((s, item) => s + item.retainedProfit, 0);
  const stageDirectPnl = stageValuation - stageInvested;
  const stageTotalPnl = stageValuation + stageRetained - stageInvested;
  const currentStage: CurrentStageSummary = {
    totalInvested: stageInvested,
    totalValuation: stageValuation,
    totalRetainedProfit: stageRetained,
    directMarketPnl: stageDirectPnl,
    totalStagePnl: stageTotalPnl,
    totalStageReturn: stageInvested > 0 ? stageTotalPnl / stageInvested : 0,
    legacyTailValue,
    items: currentStageItems,
  };

  const totalRiskProfit = totalRiskValue - totalRiskInvested;
  const totalRiskReturnRate = totalRiskInvested > 0 ? totalRiskProfit / totalRiskInvested : 0;
  const totalCombinedPnl = totalRiskProfit + closedRealizedPnl;

  const totalExtractedProfit = data.profitRecords.reduce((s, r) => s + r.amount, 0);
  const totalCommissionPaid = data.commissionRecords.reduce((s, r) => s + r.amount, 0);
  const totalInterestPaid = data.interestRecords
    .filter(isCountedInterestRecord)
    .reduce((s, r) => s + r.amount, 0);
  const retainedSurplus = totalExtractedProfit - totalCommissionPaid - totalInterestPaid;
  const retentionRate = totalExtractedProfit > 0 ? retainedSurplus / totalExtractedProfit : 0;

  const asOf = data.snapshotDate || todayIso();
  const investorLiabilities: InvestorLiabilityRow[] = [];
  let protectedPrincipalTotal = 0;
  let managerOwnPrincipal = 0;
  let totalAccruedFixedInterest = 0;
  let totalPaidFixedInterest = 0;
  let totalUnpaidFixedInterest = 0;

  for (const inv of realInvestors) {
    const role = resolveInvestorRole(inv);
    if (role === 'aggregate') continue;
    const netPrincipal = (inv.fundFlow || []).reduce(
      (s, f) => s + (f.type === 'deposit' ? f.amount : -f.amount),
      0
    );
    const invInt = data.interestRecords.filter((r) => r.investorId === inv.id);
    const seg = computeSegmentedInterest(
      inv.fundFlow || [],
      inv.fixedRate,
      invInt,
      asOf,
      data.settings?.interestBasisDays || 365
    );
    const isProtected = role === 'fixed_protected';
    if (isProtected) {
      protectedPrincipalTotal += netPrincipal;
      totalAccruedFixedInterest += seg.totalAccrued;
      totalPaidFixedInterest += seg.totalPaid;
      totalUnpaidFixedInterest += Math.max(0, seg.unpaidBalance);
    } else {
      managerOwnPrincipal += netPrincipal;
    }
    investorLiabilities.push({
      investorId: inv.id,
      name: inv.name,
      role,
      netPrincipal,
      fixedRate: inv.fixedRate,
      accruedInterest: seg.totalAccrued,
      paidInterest: seg.totalPaid,
      unpaidInterest: seg.unpaidBalance,
      totalClaim: isProtected ? netPrincipal + Math.max(0, seg.unpaidBalance) : netPrincipal,
    });
  }

  investorLiabilities.sort((a, b) => {
    if (a.role !== b.role) return a.role === 'fixed_protected' ? -1 : 1;
    return b.netPrincipal - a.netPrincipal;
  });

  const totalContributorPrincipal = protectedPrincipalTotal + managerOwnPrincipal;
  const totalProtectedLiability = protectedPrincipalTotal + totalUnpaidFixedInterest;

  return {
    riskProductCount,
    closedProductCount,
    realInvestorCount: realInvestors.length,
    totalRiskInvested,
    totalRiskValue,
    totalRiskProfit,
    totalRiskReturnRate,
    closedRealizedPnl,
    totalCombinedPnl,
    cashReserveValue,
    totalAum: totalRiskValue + cashReserveValue,
    totalExtractedProfit,
    totalCommissionPaid,
    totalInterestPaid,
    retainedSurplus,
    retentionRate,
    protectedPrincipalTotal,
    managerOwnPrincipal,
    totalContributorPrincipal,
    totalAccruedFixedInterest,
    totalPaidFixedInterest,
    totalUnpaidFixedInterest,
    totalProtectedLiability,
    investorLiabilities,
    currentStage,
  };
}

/* ── 5. 新旧账务口径对账对比（迁移审计专用） ── */

export interface ReconciliationRow {
  investorId: string;
  investorName: string;
  netInvested: number;
  legacyValuation: number;
  v2Valuation: number;
  valuationDiff: number;
  legacyAccruedInterest: number;
  v2SegmentedInterest: number;
  interestDiff: number;
  paidInterest: number;
}

export function computeReconciliationReport(
  data: PlatformDataV2,
  asOfDate?: string
): ReconciliationRow[] {
  const refDate = asOfDate || data.snapshotDate || todayIso();

  return data.investors
    .filter((i) => !i.demo)
    .map((inv) => {
      const v2 = computeInvestorAnalytics(
        inv,
        data.products,
        data.interestRecords,
        data.profitRecords,
        refDate
      );

      // 还原旧版逻辑：按产品总市值 × (份额成本 / 产品净投入)
      let legacyValuation = 0;
      for (const pos of v2.positions) {
        const prod = data.products.find((p) => p.id === pos.productId);
        if (!prod) continue;
        const dep = prod.transactions
          .filter((t) => t.type === 'deposit')
          .reduce((s, t) => s + t.amount, 0);
        const wd = prod.transactions
          .filter((t) => t.type === 'withdrawal')
          .reduce((s, t) => s + t.amount, 0);
        const net = dep - wd;
        const latestV =
          prod.valueHistory.length > 0
            ? [...prod.valueHistory].sort((a, b) => b.date.localeCompare(a.date))[0].value
            : 0;
        if (net > 0) {
          legacyValuation += (latestV * pos.costBasis) / net;
        }
      }

      // 还原旧版利息逻辑：净本金 × 利率 × (asOfDate - joinedAt) / 365
      let legacyAccruedInterest = 0;
      if (inv.fixedRate != null && inv.joinedAt && v2.netInvested > 0) {
        const days = Math.max(0, diffDaysUtc(inv.joinedAt, refDate));
        legacyAccruedInterest = (v2.netInvested * inv.fixedRate * days) / 365;
      }

      return {
        investorId: inv.id,
        investorName: inv.name,
        netInvested: v2.netInvested,
        legacyValuation,
        v2Valuation: v2.totalMarketValue,
        valuationDiff: v2.totalMarketValue - legacyValuation,
        legacyAccruedInterest,
        v2SegmentedInterest: v2.interest.totalAccrued,
        interestDiff: v2.interest.totalAccrued - legacyAccruedInterest,
        paidInterest: v2.interest.totalPaid,
      };
    });
}
