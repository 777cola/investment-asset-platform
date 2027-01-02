import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import type { EChartsCoreOption } from 'echarts/core';
import { EChartBox, getChartPalette } from '../../components/EChartBox';
import { PremiumNavChart, type NavChartPoint } from '../../components/PremiumNavChart';
import { StrategyTransitionFlow } from '../../components/StrategyTransitionFlow';
import { FixedIncomeVisualCard } from '../../components/FixedIncomeVisualCard';
import { CapitalJourneyCard } from '../../components/CapitalJourneyCard';
import { ProductDetailView } from '../../components/ProductDetailView';
import { ReportPreviewModal } from '../../components/ReportPreviewModal';
import { NineGridMatrix } from './NineGridMatrix';
import {
  NavComparisonCard,
  alignBenchmarkValue,
  resolveProductBenchmark,
} from './NavComparisonCard';
import {
  computeProductAnalytics,
  computeInvestorAnalytics,
  computeProductStageBreakdown,
  fmtCurrency,
  fmtCurrencyCompact,
  fmtCurrencyExact,
  fmtNav,
  fmtPct,
  fmtShares,
  fmtSignedPct,
  todayIso,
  type ProductStageBreakdown,
} from '../../core/finance';
import {
  deriveDemoAnnualPhases,
  resolveDemoBenchmark,
  type DemoBenchmarkMode,
} from '../../core/demoBenchmarks';
import { isCountedInterestRecord, resolveInvestorRole, type InvestorSliceV2 } from '../../core/schema';
import type { I18nKey, Lang } from '../../i18n/dict';
import {
  localizeCommonNote,
  localizeInvestorName,
  localizePhaseLabel,
  localizePhaseShortLabel,
  localizePlatformName,
  localizeProductName,
  localizeShortPlatform,
  tr,
} from '../../i18n/localize';

export type InvestorTab = 'overview' | 'positions' | 'interest' | 'notices';

interface InvestorPortalProps {
  slice: InvestorSliceV2;
  activeTab: InvestorTab;
  theme: 'light' | 'dark';
  lang: Lang;
  t: (key: I18nKey, params?: Record<string, string | number>) => string;
  isAdminPreview?: boolean;
  onReturnToAdmin?: () => void;
  onSelectTab?: (tab: string) => void;
  onWipNotice?: (featureLabel: string) => void;
}

export function InvestorPortal({
  slice,
  activeTab,
  theme,
  lang,
  t,
  isAdminPreview,
  onReturnToAdmin,
  onSelectTab,
  onWipNotice,
}: InvestorPortalProps) {
  const {
    investor,
    products,
    interestRecords,
    profitRecords,
    commissionRecords = [],
    benchmarks,
    snapshotDate,
  } = slice;
  const isDemo = investor.demo;
  const [posPhaseFilters, setPosPhaseFilters] = useState<Record<string, string>>({});
  const [posChartLayout, setPosChartLayout] = useState<'focus' | 'grid'>('focus');
  const [focusedPosId, setFocusedPosId] = useState<string>('');
  const [inspectProductId, setInspectProductId] = useState<string | null>(null);
  const [demoBenchMode, setDemoBenchMode] = useState<DemoBenchmarkMode>('nineGridEqual');
  const [showDailyReport, setShowDailyReport] = useState(false);

  const handleInspectProduct = (productId: string) => {
    setInspectProductId(productId);
    if (activeTab !== 'positions') {
      onSelectTab?.('positions');
    }
  };

  const analytics = useMemo(
    () =>
      computeInvestorAnalytics(
        investor,
        products,
        interestRecords,
        profitRecords,
        isDemo ? investor.lastReview || snapshotDate : snapshotDate
      ),
    [investor, products, interestRecords, profitRecords, snapshotDate, isDemo]
  );

  const productAnalyticsMap = useMemo(() => {
    const m = new Map<string, ReturnType<typeof computeProductAnalytics>>();
    for (const p of products) {
      m.set(p.id, computeProductAnalytics(p, profitRecords));
    }
    return m;
  }, [products, profitRecords]);

  // 拆解各实盘策略（含已结清多阶段策略）的「当期在途 + 当期已落袋」与「前序阶段本金回撤 + 中途分红 + 全周期加总」
  const productBreakdownMap = useMemo(() => {
    const m = new Map<string, ProductStageBreakdown>();
    for (const p of products) {
      const pa = productAnalyticsMap.get(p.id);
      if (!pa || p.category === 'cash' || p.excludeFromRiskTotal) continue;
      if (pa.isWindingDown) continue;
      if (pa.isClosed && p.phases.length < 2) continue;
      m.set(p.id, computeProductStageBreakdown(p, pa, profitRecords, commissionRecords, 1));
    }
    return m;
  }, [products, productAnalyticsMap, profitRecords, commissionRecords]);

  // 按投资人在该策略当期本金中的归属比例缩放阶段明细（妈妈与总览均为 100% 持有中信阶段三）
  const investorBreakdownFor = (pos: {
    productId: string;
    costBasis: number;
    totalSubscribedCost?: number;
  }): ProductStageBreakdown | null => {
    const prod = products.find((p) => p.id === pos.productId);
    const pa = productAnalyticsMap.get(pos.productId);
    if (!prod || !pa || prod.category === 'cash' || prod.excludeFromRiskTotal) return null;
    if (pa.isWindingDown) return null;
    if (pa.isClosed && prod.phases.length < 2) return null;
    const isAgg = resolveInvestorRole(investor) === 'aggregate';
    let ratio = 1;
    if (!isAgg) {
      if (pa.currentPhaseInvested > 0) {
        ratio = Math.min(1, pos.costBasis / pa.currentPhaseInvested);
      } else if (pa.isClosed && prod.transition?.targetProductId && prod.transition.amount > 0) {
        const tgtPos = analytics.positions.find(
          (p) => p.productId === prod.transition?.targetProductId
        );
        ratio = tgtPos ? Math.min(1, tgtPos.costBasis / prod.transition.amount) : 1;
      }
    }
    if (Math.abs(ratio - 1) < 1e-4) {
      return productBreakdownMap.get(pos.productId) || null;
    }
    return computeProductStageBreakdown(prod, pa, profitRecords, commissionRecords, ratio);
  };

  const investorStageRetainedFor = (pos: { productId: string; costBasis: number }) =>
    investorBreakdownFor(pos)?.currentRetained ?? 0;

  const allocationSlices = useMemo(() => {
    const pal = getChartPalette(theme);
    const activeNonZero = analytics.activePositions.filter((pos) => pos.marketValue > 0);
    const total = activeNonZero.reduce((sum, p) => sum + p.marketValue, 0);
    return activeNonZero.map((pos, idx) => ({
      id: pos.productId,
      name: pos.platform
        ? `${localizePlatformName(pos.platform, lang)} · ${localizeProductName(pos.productName, lang)}`
        : localizeProductName(pos.productName, lang),
      value: Math.round(pos.marketValue),
      pct: total > 0 ? (pos.marketValue / total) * 100 : 0,
      color: pal.series[idx % pal.series.length],
    }));
  }, [analytics.activePositions, lang, theme]);

  const allocationOption: EChartsCoreOption = useMemo(() => {
    const pal = getChartPalette(theme);
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        backgroundColor: pal.tooltipBg,
        borderColor: pal.tooltipBorder,
        borderWidth: 1,
        padding: [8, 12],
        extraCssText: 'border-radius: 10px; box-shadow: 0 8px 24px rgba(15,23,42,0.12);',
        textStyle: { color: pal.textStrong, fontSize: 12 },
        formatter: (p: { name: string; value: number; percent: number }) =>
          `${p.name}<br/><strong style="font-family:DM Mono,monospace">${fmtCurrency(p.value)}</strong> (${p.percent}%)`,
      },
      series: [
        {
          type: 'pie',
          radius: ['58%', '78%'],
          center: ['50%', '50%'],
          itemStyle: {
            borderRadius: 5,
            borderWidth: 2,
            borderColor: pal.surface,
          },
          label: { show: false },
          data: allocationSlices.map((s) => ({
            name: s.name,
            value: s.value,
            itemStyle: { color: s.color },
          })),
        },
      ],
    };
  }, [allocationSlices, theme]);

  const countedInterestRecords = useMemo(
    () => interestRecords.filter(isCountedInterestRecord),
    [interestRecords]
  );
  const excludedInterestCount = interestRecords.length - countedInterestRecords.length;

  const interestChartOption: EChartsCoreOption = useMemo(() => {
    const pal = getChartPalette(theme);
    const sorted = [...countedInterestRecords].sort((a, b) => a.date.localeCompare(b.date));
    let running = 0;
    const dates: string[] = [];
    const single: number[] = [];
    const cum: number[] = [];
    for (const r of sorted) {
      running += r.amount;
      dates.push(r.date);
      single.push(r.amount);
      cum.push(running);
    }
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: pal.tooltipBg,
        borderColor: pal.tooltipBorder,
        borderWidth: 1,
        padding: [8, 12],
        extraCssText: 'border-radius: 10px; box-shadow: 0 8px 24px rgba(15,23,42,0.12);',
        textStyle: { color: pal.textStrong, fontFamily: 'DM Mono, monospace', fontSize: 12 },
      },
      legend: { bottom: 0, textStyle: { color: pal.text, fontSize: 11 } },
      grid: { left: 10, right: 16, top: 18, bottom: 38, containLabel: true },
      xAxis: {
        type: 'category',
        data: dates,
        axisLine: { lineStyle: { color: pal.axisLine } },
        axisTick: { show: false },
        axisLabel: { color: pal.text, fontFamily: 'DM Mono, monospace', fontSize: 10.5 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: pal.gridLine, type: 'dashed' } },
        axisLabel: {
          color: pal.text,
          fontFamily: 'DM Mono, monospace',
          fontSize: 10.5,
          formatter: (v: number) => `¥${(v / 1000).toFixed(0)}k`,
        },
      },
      series: [
        {
          name: t('paidInterest'),
          type: 'line',
          data: cum,
          smooth: 0.25,
          lineStyle: { width: 2.3, color: pal.brand },
          itemStyle: { color: pal.brand },
          areaStyle: { color: theme === 'dark' ? 'rgba(91,147,245,0.12)' : 'rgba(26,75,140,0.08)' },
        },
        {
          name: t('amount'),
          type: 'bar',
          barMaxWidth: 20,
          data: single,
          itemStyle: { color: pal.up, opacity: 0.72, borderRadius: [4, 4, 0, 0] },
        },
      ],
    };
  }, [countedInterestRecords, t, theme]);

  const catLabel = (cat: string) => {
    const map: Record<string, I18nKey> = {
      equity: 'catEquity',
      fund: 'catFund',
      futures: 'catFutures',
      bond: 'catBond',
      commodity: 'catCommodity',
      reit: 'catReit',
      cash: 'catCash',
      other: 'catOther',
    };
    return t(map[cat] || 'catOther');
  };

  const statusMeta = (status: string) => {
    if (status === 'closed') {
      return { label: t('statusClosed'), color: 'var(--down)' };
    }
    if (status === 'winding_down') {
      return { label: t('statusWindingDown'), color: 'var(--warn)' };
    }
    return { label: t('statusActive'), color: 'var(--up)' };
  };

  const effectiveAsOf = isDemo ? investor.lastReview || snapshotDate : snapshotDate;
  const displaySnapshotDate =
    [snapshotDate, analytics.latestUpdateDate].filter(Boolean).sort().at(-1) || snapshotDate;
  const isProtected = analytics.isPrincipalProtected && investor.fixedRate != null;

  const cashPositions = useMemo(
    () => (isDemo ? [] : analytics.activePositions.filter((pos) => pos.category === 'cash')),
    [analytics.activePositions, isDemo]
  );

  const runningPositions = useMemo(
    () =>
      isDemo
        ? analytics.activePositions
        : analytics.activePositions.filter(
            (pos) => pos.status !== 'winding_down' && pos.category !== 'cash'
          ),
    [analytics.activePositions, isDemo]
  );

  const archivedPositions = useMemo(
    () =>
      isDemo
        ? analytics.closedPositions
        : [
            ...analytics.closedPositions,
            ...analytics.activePositions.filter((pos) => pos.status === 'winding_down'),
          ],
    [analytics.activePositions, analytics.closedPositions, isDemo]
  );

  const archivedRowMetrics = (pos: (typeof archivedPositions)[number]) => {
    const prod = products.find((p) => p.id === pos.productId);
    const isWinding = pos.status === 'winding_down';
    const isMultiPhase = Boolean(prod && prod.phases.length >= 2);
    const bd = isMultiPhase ? investorBreakdownFor(pos) : null;
    const targetProd = prod?.transition?.targetProductId
      ? products.find((p) => p.id === prod.transition?.targetProductId)
      : null;
    const targetPos = targetProd
      ? analytics.positions.find((p) => p.productId === targetProd.id)
      : null;
    const origCost =
      isMultiPhase && bd && bd.priorPeakPrincipal > 0
        ? bd.priorPeakPrincipal
        : pos.totalSubscribedCost;
    const transferredOut =
      isMultiPhase && prod?.transition
        ? targetPos
          ? targetPos.costBasis
          : prod.transition.amount
        : pos.totalRedeemedAmount;
    const pnl = isWinding ? pos.totalPnl : pos.realizedPnl;
    const ret = origCost > 0 ? pnl / origCost : isWinding ? pos.totalReturnRate : pos.returnRate;
    const retainedProfit = bd?.allCycleRetained ?? 0;
    return { prod, targetProd, isWinding, isMultiPhase, origCost, transferredOut, pnl, ret, retainedProfit };
  };

  const chartablePositions = useMemo(
    () =>
      [...runningPositions, ...archivedPositions].filter((pos) => {
        if (pos.category === 'cash') return false;
        const pa = productAnalyticsMap.get(pos.productId);
        return Boolean(pa && pa.navSeries.length > 0);
      }),
    [runningPositions, archivedPositions, productAnalyticsMap]
  );

  const activeFocusedPos =
    chartablePositions.find((p) => p.productId === focusedPosId) || chartablePositions[0] || null;

  const renderAllocationAndPositions = () => {
    const runningCostTotal = runningPositions.reduce((s, p) => s + p.costBasis, 0);
    const runningValTotal = runningPositions.reduce((s, p) => s + p.marketValue, 0);
    const archivedTailTotal = archivedPositions.reduce((s, p) => s + p.marketValue, 0);

    // 若底层实盘策略有阶段投入（总览/实盘视角），同步计算各策略当前新阶段对应投入（中信阶段三 43万、中泰第二阶段 84.3万、股票 0）
    const isAggregate = resolveInvestorRole(investor) === 'aggregate';
    const currentStageDisplayCost = (pos: (typeof runningPositions)[number]) => {
      const pa = productAnalyticsMap.get(pos.productId);
      if (isAggregate && pa) return pa.currentPhaseInvested;
      return pos.costBasis;
    };
    const stageCostTotal = runningPositions.reduce(
      (s, p) => s + currentStageDisplayCost(p),
      0
    );
    const stageRetainedTotal = runningPositions.reduce(
      (s, p) => s + investorStageRetainedFor(p),
      0
    );
    const stageTotalPnl = runningValTotal + stageRetainedTotal - (isAggregate ? stageCostTotal : runningCostTotal);
    const stageCostBase = isAggregate ? stageCostTotal : runningCostTotal;
    const stageTotalRet = stageCostBase > 0 ? stageTotalPnl / stageCostBase : 0;

    // 整理前序历史阶段结转记录（含已结清转现金备用的中信期货阶段一/二：150万回落至43万，同时体现中途已落袋净分红 ¥206,664）
    const priorPhaseBreakdowns = [...runningPositions, ...archivedPositions]
      .map((pos) => ({ pos, bd: investorBreakdownFor(pos) }))
      .filter(
        (item): item is { pos: (typeof runningPositions)[number]; bd: ProductStageBreakdown } =>
          Boolean(item.bd && item.bd.hasPriorPhaseHistory)
      );

    return (
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[0.64fr_1.56fr] items-stretch">
        {/* 左：资产配置分布（环形图 + 占比清单） */}
        <section className="kh-card p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <h2 className="kh-section-title">{t('allocationChartTitle')}</h2>
            <p className="kh-section-sub">{t('allocationChartSub')}</p>
          </div>
          {allocationSlices.length > 0 ? (
            <>
              <div className="my-2">
                <EChartBox option={allocationOption} height={192} />
              </div>
              <div className="flex flex-col divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-2">
                {allocationSlices.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ background: s.color }}
                      />
                      <span className="truncate font-medium text-[var(--text-secondary)]">
                        {s.name}
                      </span>
                    </span>
                    <span className="num shrink-0 font-semibold text-[var(--text-primary)]">
                      {fmtCurrencyCompact(s.value, lang)}
                      <span className="ml-2 text-[var(--text-tertiary)] font-normal">
                        {s.pct.toFixed(1)}%
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-sm text-[var(--text-tertiary)]">
              {t('noData')}
            </div>
          )}
        </section>

        {/* 右：持仓份额明细（左侧 1 列策略名 + 右侧上下双分支展示「在途现值 / 当期落袋」与淡色加总，历史阶段归档单列下方） */}
        <section className="kh-card p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[var(--brand)]" />
                  <h2 className="kh-section-title">
                    {t('positionsTableTitle')} ·{' '}
                    {tr(lang, '当前新阶段主力', '當前新階段主力', 'Active Core Stage')}
                  </h2>
                </div>
                <p className="kh-section-sub">
                  {tr(
                    lang,
                    '在途账户与当期已落袋利润分列呈现，淡色小字标注当期及全周期加总（历史退出与前序阶段单列下方）',
                    '在途帳戶與當期已落袋利潤分列呈現，淡色小字標註當期及全週期加總（歷史退出與前序階段單列下方）',
                    'Active equity and realized stage profit displayed on separate branches with muted subtotals (archived strategies listed below).'
                  )}
                </p>
              </div>
              {runningPositions.length > 0 && (
                <span className="num text-xs text-[var(--text-tertiary)]">
                  {tr(lang, '在途估值', '在途估值', 'Active Val.')}{' '}
                  <strong className="text-[var(--text-primary)]">
                    {fmtCurrencyCompact(runningValTotal, lang)}
                  </strong>
                  {stageRetainedTotal > 0 && (
                    <span className="ml-2 text-[var(--up)]">
                      · {tr(lang, '当期落袋', '當期落袋', 'Realized')} +
                      {fmtCurrencyCompact(stageRetainedTotal, lang)}
                    </span>
                  )}
                </span>
              )}
            </div>

            {runningPositions.length > 0 ? (
              <div className="kh-squircle overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
                {/* 桌面端列头 */}
                <div className="hidden lg:grid lg:grid-cols-[minmax(175px,0.92fr)_2.4fr] border-b border-[var(--border)] bg-[var(--surface-2)] text-[0.7rem] font-semibold text-[var(--text-tertiary)]">
                  <div className="px-4 py-2.5 border-r border-[var(--border-subtle)]">
                    {tr(lang, '策略 / 当前阶段', '策略 / 當前階段', 'Strategy / Current Phase')}
                  </div>
                  <div className="grid grid-cols-[minmax(96px,0.85fr)_1fr_1fr_1.15fr] items-center gap-3 pl-6 pr-4 py-2.5">
                    <span>{tr(lang, '分支口径', '分支口徑', 'Branch')}</span>
                    <span className="text-right">
                      {isAggregate ? tr(lang, '当期投入', '當期投入', 'Stage Cap') : t('costBasis')} /{' '}
                      {tr(lang, '明细', '明細', 'Details')}
                    </span>
                    <span className="text-right">
                      {tr(lang, '当前估值 / 已落袋', '當前估值 / 已落袋', 'Valuation / Realized')}
                    </span>
                    <span className="text-right">
                      {tr(lang, '变动 · 净值与回撤', '變動 · 淨值與回撤', 'Change · NAV & DD')}
                    </span>
                  </div>
                </div>

                <div className="divide-y divide-[var(--border)]">
                  {runningPositions.map((pos) => {
                    const pa = productAnalyticsMap.get(pos.productId);
                    const bd = investorBreakdownFor(pos);
                    const costShown = currentStageDisplayCost(pos);
                    const curNav = pa?.currentPhaseUnitNav ?? pos.latestUnitNav;
                    const curRet = pa?.currentPhaseReturn ?? pos.returnRate;
                    const curMdd = pa?.currentPhaseMaxDrawdown ?? 0;
                    const phaseText = pa?.currentPhase
                      ? localizePhaseLabel(pa.currentPhase, lang)
                      : localizePlatformName(pos.platform, lang);
                    const retained = bd?.currentRetained ?? 0;
                    const directDiff = pos.marketValue - costShown;
                    const directRet = costShown > 0 ? directDiff / costShown : curRet;
                    const combinedVal = pos.marketValue + retained;
                    const combinedPnl = directDiff + retained;
                    const combinedRet = costShown > 0 ? combinedPnl / costShown : curRet;
                    const hasDualBranch = retained > 0;

                    return (
                      <div
                        key={pos.productId}
                        className="grid grid-cols-1 lg:grid-cols-[minmax(175px,0.92fr)_2.4fr]"
                      >
                        {/* 左侧单列：策略名称与运行阶段 */}
                        <div className="flex flex-col justify-center gap-1 px-4 py-3.5 lg:border-r lg:border-[var(--border-subtle)] bg-[var(--surface-2)]/35 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[0.84rem] text-[var(--text-primary)] leading-snug">
                              {localizePlatformName(pos.platform, lang)} ·{' '}
                              {localizeProductName(pos.productName, lang)}
                            </span>
                            <span className="kh-status-dot text-[var(--up)]">
                              {t('statusActive')}
                            </span>
                          </div>
                          <div className="text-[0.72rem] leading-snug text-[var(--text-tertiary)]">
                            {phaseText}
                          </div>
                        </div>

                        {/* 右侧：有落袋收益时拆为上下两分支 + 底部淡色加总，无落袋收益时保持单行对齐 */}
                        <div className="flex flex-col justify-center">
                          {hasDualBranch && bd ? (
                            <>
                              <div className="kh-branch-list">
                                {/* 上分支：当前阶段在途成本与最新估值 */}
                                <div className="kh-branch-item">
                                  <div className="grid grid-cols-2 lg:grid-cols-[minmax(96px,0.85fr)_1fr_1fr_1.15fr] items-center gap-x-3 gap-y-2 py-3 pr-4">
                                    <div className="col-span-2 lg:col-span-1 flex items-center gap-1.5 min-w-0">
                                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)] shrink-0" />
                                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                                        {tr(lang, '账户在途', '帳戶在途', 'Active')}
                                      </span>
                                    </div>
                                    <div className="num text-left lg:text-right min-w-0">
                                      <div className="text-[0.65rem] text-[var(--text-tertiary)] lg:hidden">
                                        {isAggregate
                                          ? tr(lang, '当期投入', '當期投入', 'Stage Cap')
                                          : t('costBasis')}
                                      </div>
                                      <div className="text-[0.82rem] font-medium text-[var(--text-secondary)]">
                                        {fmtCurrency(costShown)}
                                      </div>
                                      <div className="text-[0.66rem] text-[var(--text-tertiary)]">
                                        {tr(lang, '期初成本', '期初成本', 'Cost Basis')}
                                      </div>
                                    </div>
                                    <div className="num text-right min-w-0">
                                      <div className="text-[0.65rem] text-[var(--text-tertiary)] lg:hidden">
                                        {tr(lang, '当前估值', '當前估值', 'Valuation')}
                                      </div>
                                      <div className="text-[0.86rem] font-bold text-[var(--text-primary)]">
                                        {fmtCurrency(pos.marketValue)}
                                      </div>
                                      <div className="text-[0.66rem] text-[var(--text-tertiary)]">
                                        {tr(lang, '账户现值', '帳戶現值', 'Live Equity')}
                                      </div>
                                    </div>
                                    <div className="num col-span-2 lg:col-span-1 text-left lg:text-right min-w-0">
                                      <div
                                        className="text-xs font-semibold"
                                        style={{
                                          color: directDiff >= 0 ? 'var(--up)' : 'var(--down)',
                                        }}
                                      >
                                        {directDiff >= 0 ? '+' : ''}
                                        {fmtCurrency(directDiff)} ({fmtSignedPct(directRet)})
                                      </div>
                                      <div className="text-[0.68rem] text-[var(--text-tertiary)]">
                                        {tr(lang, '净值', '淨值', 'NAV')} {fmtNav(curNav)} ·{' '}
                                        {tr(lang, '回撤', '回撤', 'DD')} -{fmtPct(curMdd)}
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {/* 下分支：当期已落袋净留存利润 */}
                                <div className="kh-branch-item border-t border-dashed border-[var(--border-subtle)]">
                                  <div className="grid grid-cols-2 lg:grid-cols-[minmax(96px,0.85fr)_1fr_1fr_1.15fr] items-center gap-x-3 gap-y-2 py-2.5 pr-4">
                                    <div className="col-span-2 lg:col-span-1 flex items-center gap-1.5 min-w-0">
                                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--up)] shrink-0" />
                                      <span className="text-xs font-semibold text-[var(--up)]">
                                        {tr(lang, '当期已落袋', '當期已落袋', 'Realized')}
                                      </span>
                                    </div>
                                    <div className="num text-left lg:text-right text-[0.72rem] text-[var(--text-tertiary)] min-w-0">
                                      {tr(lang, '提取', '提取', 'Extracted')}{' '}
                                      {fmtCurrencyCompact(bd.currentExtracted, lang)} ·{' '}
                                      {tr(lang, '分成', '分成', 'Split')} -
                                      {fmtCurrencyCompact(bd.currentCommission, lang)}
                                    </div>
                                    <div className="num text-right min-w-0">
                                      <div className="text-[0.86rem] font-bold text-[var(--up)]">
                                        +{fmtCurrency(retained)}
                                      </div>
                                      <div className="text-[0.66rem] text-[var(--text-tertiary)]">
                                        {tr(lang, '已实现净留存', '已實現淨留存', 'Net Realized')}
                                      </div>
                                    </div>
                                    <div className="col-span-2 lg:col-span-1 text-[0.68rem] text-[var(--text-tertiary)] text-left lg:text-right">
                                      {tr(
                                        lang,
                                        '归属本阶段 · 不计入在途现值',
                                        '歸屬本階段 · 不計入在途現值',
                                        'Current stage · Excl. from live equity'
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* 淡色小字加总条：当期合计 + 含前序阶段全周期加总 */}
                              <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-2)]/55 px-4 py-2 text-[0.7rem] leading-relaxed text-[var(--text-tertiary)] flex flex-col gap-0.5">
                                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                                  <span>
                                    {tr(lang, '当期加总：账户', '當期加總：帳戶', 'Stage Total: Account')}{' '}
                                    {fmtCurrency(pos.marketValue)} +{' '}
                                    {tr(lang, '已落袋', '已落袋', 'Realized')} {fmtCurrency(retained)} ={' '}
                                    <span className="num font-medium text-[var(--text-secondary)]">
                                      {fmtCurrency(combinedVal)}
                                    </span>
                                  </span>
                                  <span className="num">
                                    {tr(lang, '当期净盈亏', '當期淨盈虧', 'Stage Net P&L')}{' '}
                                    <span
                                      className="font-medium"
                                      style={{
                                        color: combinedPnl >= 0 ? 'var(--up)' : 'var(--down)',
                                        opacity: 0.88,
                                      }}
                                    >
                                      {combinedPnl >= 0 ? '+' : ''}
                                      {fmtCurrency(combinedPnl)} ({fmtSignedPct(combinedRet)})
                                    </span>
                                  </span>
                                </div>
                                {bd.hasPriorPhaseHistory && (
                                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 opacity-80">
                                    <span>
                                      {tr(
                                        lang,
                                        `全周期加总（含前序 ${fmtCurrencyCompact(bd.priorPeakPrincipal, lang)} 阶段及中途分红）：账户 ${fmtCurrency(pos.marketValue)} + 累计净分红 ${fmtCurrency(bd.allCycleRetained)} = `,
                                        `全週期加總（含前序 ${fmtCurrencyCompact(bd.priorPeakPrincipal, lang)} 階段及中途分紅）：帳戶 ${fmtCurrency(pos.marketValue)} + 累計淨分紅 ${fmtCurrency(bd.allCycleRetained)} = `,
                                        `Full Cycle (incl. prior ${fmtCurrencyCompact(bd.priorPeakPrincipal, lang)} & distributions): Account ${fmtCurrency(pos.marketValue)} + Realized ${fmtCurrency(bd.allCycleRetained)} = `
                                      )}
                                      <span className="num font-medium text-[var(--text-secondary)]">
                                        {fmtCurrency(bd.allCycleTotalValue)}
                                      </span>
                                    </span>
                                    <span className="num">
                                      {tr(lang, '全周期净盈亏', '全週期淨盈虧', 'Full-Cycle P&L')}{' '}
                                      <span
                                        style={{
                                          color:
                                            bd.allCycleNetPnl >= 0 ? 'var(--up)' : 'var(--down)',
                                          opacity: 0.85,
                                        }}
                                      >
                                        {bd.allCycleNetPnl >= 0 ? '+' : ''}
                                        {fmtCurrency(bd.allCycleNetPnl)} (
                                        {fmtSignedPct(bd.allCycleNetReturn)})
                                      </span>
                                    </span>
                                  </div>
                                )}
                              </div>
                            </>
                          ) : (
                            <div className="grid grid-cols-2 lg:grid-cols-[minmax(96px,0.85fr)_1fr_1fr_1.15fr] items-center gap-x-3 gap-y-2 pl-4 lg:pl-6 pr-4 py-3.5">
                              <div className="col-span-2 lg:col-span-1 flex items-center gap-1.5">
                                <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)] shrink-0" />
                                <span className="text-xs font-semibold text-[var(--text-primary)]">
                                  {tr(lang, '账户在途', '帳戶在途', 'Active')}
                                </span>
                              </div>
                              <div className="num text-left lg:text-right min-w-0">
                                <div className="text-[0.65rem] text-[var(--text-tertiary)] lg:hidden">
                                  {isAggregate
                                    ? tr(lang, '当期投入', '當期投入', 'Stage Cap')
                                    : t('costBasis')}
                                </div>
                                <div className="text-[0.82rem] font-medium text-[var(--text-secondary)]">
                                  {fmtCurrency(costShown)}
                                </div>
                              </div>
                              <div className="num text-right min-w-0">
                                <div className="text-[0.65rem] text-[var(--text-tertiary)] lg:hidden">
                                  {tr(lang, '当前估值', '當前估值', 'Valuation')}
                                </div>
                                <div className="text-[0.86rem] font-bold text-[var(--text-primary)]">
                                  {fmtCurrency(pos.marketValue)}
                                </div>
                              </div>
                              <div className="num col-span-2 lg:col-span-1 text-left lg:text-right min-w-0">
                                <div
                                  className="text-xs font-semibold"
                                  style={{
                                    color: directDiff >= 0 ? 'var(--up)' : 'var(--down)',
                                  }}
                                >
                                  {directDiff >= 0 ? '+' : ''}
                                  {fmtCurrency(directDiff)} ({fmtSignedPct(directRet)})
                                </div>
                                <div className="text-[0.68rem] text-[var(--text-tertiary)]">
                                  {tr(lang, '净值', '淨值', 'NAV')} {fmtNav(curNav)}
                                  {pa?.currentPhaseDrawdownIsNotional
                                    ? ` (${fmtSignedPct(curRet)} ${t('nominalTag')})`
                                    : ''}{' '}
                                  · {tr(lang, '回撤', '回撤', 'DD')} -{fmtPct(curMdd)}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 当前阶段主力合计底栏 */}
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5 text-xs">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {tr(
                      lang,
                      '当前阶段主力合计（股票与基金当期投入 ¥0）',
                      '當前階段主力合計（股票與基金當期投入 ¥0）',
                      'Active Core Stage Total (Equities & Funds ¥0)'
                    )}
                  </span>
                  <div className="num flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="text-[var(--text-tertiary)]">
                      {tr(lang, '当期投入', '當期投入', 'Capital')}{' '}
                      <strong className="text-[var(--text-primary)]">
                        {fmtCurrency(stageCostBase)}
                      </strong>
                    </span>
                    <span className="text-[var(--text-tertiary)]">
                      {tr(lang, '在途估值', '在途估值', 'Active Val.')}{' '}
                      <strong className="text-[var(--text-primary)]">
                        {fmtCurrency(runningValTotal)}
                      </strong>
                    </span>
                    {stageRetainedTotal > 0 && (
                      <span className="text-[var(--up)] font-semibold">
                        {tr(lang, '已落袋', '已落袋', 'Realized')} +{fmtCurrency(stageRetainedTotal)}
                      </span>
                    )}
                    <span
                      className="font-bold"
                      style={{ color: stageTotalPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
                    >
                      {tr(lang, '当期盈亏', '當期盈虧', 'Stage P&L')}{' '}
                      {stageTotalPnl >= 0 ? '+' : ''}
                      {fmtCurrency(stageTotalPnl)} ({fmtSignedPct(stageTotalRet)})
                    </span>
                    {archivedTailTotal > 0 && (
                      <span className="text-[0.7rem] text-[var(--text-tertiary)]">
                        {tr(lang, '另含尾仓', '另含尾倉', '+ Residual Tail')}{' '}
                        {fmtCurrency(archivedTailTotal)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-[var(--text-tertiary)]">
                {t('noData')}
              </div>
            )}

            {/* 银行现金备用金留存条（与风险策略明确分开，不计入风险波动） */}
            {cashPositions.length > 0 && (
              <div className="mt-3.5 flex flex-col gap-2">
                {cashPositions.map((cpos) => (
                  <div
                    key={`ov-cash-${cpos.productId}`}
                    className="kh-squircle flex flex-wrap items-center justify-between gap-2.5 rounded-[11px] border border-[var(--brand-border)] bg-[var(--brand-soft)]/50 px-4 py-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="h-2 w-2 rounded-full bg-[var(--brand)] shrink-0" />
                      <span className="font-bold text-[var(--text-primary)]">
                        {localizePlatformName(cpos.platform, lang)} ·{' '}
                        {localizeProductName(cpos.productName, lang)}
                      </span>
                      <span className="kh-squircle rounded-[6px] bg-[var(--surface)] px-2 py-0.5 text-[0.68rem] font-semibold text-[var(--brand)]">
                        {tr(lang, '现金备用 · 非风险仓位', '現金備用 · 非風險倉位', 'Cash Reserve · Non-Risk')}
                      </span>
                      <span className="text-[0.7rem] text-[var(--text-tertiary)]">
                        {tr(
                          lang,
                          '12/28 由中信期货阶段三结清转入',
                          '12/28 由中信期貨階段三結清轉入',
                          'Transferred Dec 28 from CITIC Phase 3 settlement'
                        )}
                      </span>
                    </div>
                    <div className="num flex items-center gap-2 shrink-0">
                      <strong className="text-sm font-extrabold text-[var(--text-primary)]">
                        {fmtCurrency(cpos.marketValue)}
                      </strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 历史退出 / 封盘与前序阶段归档（与当期明确分开：招商银行基金 + 东方财富股票 + 中信前序阶段分红结转） */}
          {(archivedPositions.length > 0 || priorPhaseBreakdowns.length > 0) && (
            <div className="border-t border-[var(--border)] pt-4 flex flex-col gap-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--text-tertiary)]" />
                  <span className="text-xs font-bold text-[var(--text-secondary)]">
                    {t('closedArchiveTitle')}
                    {tr(
                      lang,
                      '（历史策略与前序阶段 · 当期投入 ¥0）',
                      '（歷史策略與前序階段 · 當期投入 ¥0）',
                      ' (Historical & Prior Phases · Current Stage ¥0)'
                    )}
                  </span>
                </div>
                <span className="num text-[0.7rem] text-[var(--text-tertiary)]">
                  {tr(
                    lang,
                    `${archivedPositions.length + priorPhaseBreakdowns.length} 项历史归档`,
                    `${archivedPositions.length + priorPhaseBreakdowns.length} 項歷史歸檔`,
                    `${archivedPositions.length + priorPhaseBreakdowns.length} archived items`
                  )}
                </span>
              </div>

              {archivedPositions.length > 0 && (
                <>
                  <div className="hidden md:block overflow-x-auto">
                    <table className="kh-table">
                      <thead>
                        <tr>
                          <th>{tr(lang, '策略 / 流向', '策略 / 流向', 'Strategy / Flow')}</th>
                          <th>{t('status')}</th>
                          <th className="text-right">
                            {tr(lang, '历史原投入', '歷史原投入', 'Orig. Capital')}
                          </th>
                          <th className="text-right">{t('transferredOutLabel')}</th>
                          <th className="text-right">{t('tailPositionLabel')}</th>
                          <th className="text-right">
                            {tr(lang, '历史累计盈亏', '歷史累計盈虧', 'Historical P&L')}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {archivedPositions.map((pos) => {
                          const st = statusMeta(pos.status);
                          const { targetProd, origCost, transferredOut, pnl, ret, retainedProfit } =
                            archivedRowMetrics(pos);
                          return (
                            <tr key={pos.productId}>
                              <td>
                                <div className="font-semibold text-[var(--text-secondary)]">
                                  {localizePlatformName(pos.platform, lang)} ·{' '}
                                  {localizeProductName(pos.productName, lang)}
                                </div>
                                <div className="mt-0.5 text-xs text-[var(--text-tertiary)]">
                                  {tr(lang, '当期投入 ¥0', '當期投入 ¥0', 'Stage Cap ¥0')}
                                  {targetProd && (
                                    <span className="ml-1.5 text-[var(--brand)]">
                                      ·{' '}
                                      {targetProd.category === 'cash'
                                        ? tr(lang, '转入', '轉入', 'Moved to')
                                        : tr(lang, '转投', '轉投', 'Rotated')}{' '}
                                      → {localizeProductName(targetProd.name, lang)}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td>
                                <span className="kh-status-dot" style={{ color: st.color }}>
                                  {st.label}
                                </span>
                              </td>
                              <td className="num text-right text-[var(--text-secondary)]">
                                {fmtCurrency(origCost)}
                              </td>
                              <td className="num text-right font-semibold text-[var(--brand)]">
                                {fmtCurrency(transferredOut)}
                              </td>
                              <td className="num text-right text-[var(--text-primary)]">
                                {fmtCurrency(pos.marketValue)}
                              </td>
                              <td className="num text-right">
                                <div
                                  className="font-semibold"
                                  style={{ color: pnl >= 0 ? 'var(--up)' : 'var(--down)' }}
                                >
                                  {pnl >= 0 ? '+' : ''}
                                  {fmtCurrency(pnl)}
                                </div>
                                <div
                                  className="text-[0.7rem]"
                                  style={{ color: ret >= 0 ? 'var(--up)' : 'var(--down)' }}
                                >
                                  {fmtSignedPct(ret)}
                                </div>
                                {retainedProfit > 0 && (
                                  <div className="text-[0.68rem] font-medium text-[var(--up)]">
                                    {tr(lang, '另已落袋', '另已落袋', '+ Realized')} +
                                    {fmtCurrencyCompact(retainedProfit, lang)}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* 移动端历史退出 / 尾仓归档卡片 */}
                  <div className="flex flex-col gap-2.5 md:hidden">
                    {archivedPositions.map((pos) => {
                      const st = statusMeta(pos.status);
                      const { targetProd, origCost, transferredOut, pnl, ret, retainedProfit } =
                        archivedRowMetrics(pos);
                      return (
                        <div key={`ov-mob-arch-${pos.productId}`} className="kh-subcard p-3.5 flex flex-col gap-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-bold text-[var(--text-secondary)]">
                                  {localizePlatformName(pos.platform, lang)} ·{' '}
                                  {localizeProductName(pos.productName, lang)}
                                </span>
                                <span className="kh-status-dot text-[0.68rem]" style={{ color: st.color }}>
                                  {st.label}
                                </span>
                              </div>
                              {targetProd && (
                                <div className="mt-0.5 text-[0.68rem] text-[var(--brand)]">
                                  {targetProd.category === 'cash'
                                    ? tr(lang, '转入', '轉入', 'Moved to')
                                    : tr(lang, '转投', '轉投', 'Rotated')}{' '}
                                  → {localizeProductName(targetProd.name, lang)}
                                </div>
                              )}
                            </div>
                            <div className="num shrink-0 text-right">
                              <div
                                className="text-xs font-bold"
                                style={{ color: pnl >= 0 ? 'var(--up)' : 'var(--down)' }}
                              >
                                {pnl >= 0 ? '+' : ''}
                                {fmtCurrency(pnl)}
                              </div>
                              <div
                                className="text-[0.68rem]"
                                style={{ color: ret >= 0 ? 'var(--up)' : 'var(--down)' }}
                              >
                                {fmtSignedPct(ret)}
                              </div>
                              {retainedProfit > 0 && (
                                <div className="text-[0.64rem] font-medium text-[var(--up)]">
                                  {tr(lang, '另落袋', '另落袋', '+ Realized')} +
                                  {fmtCurrencyCompact(retainedProfit, lang)}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-2 text-[0.68rem]">
                            <div>
                              <div className="text-[var(--text-tertiary)]">
                                {tr(lang, '原投入', '原投入', 'Orig.')}
                              </div>
                              <div className="num mt-0.5 font-medium text-[var(--text-secondary)]">
                                {fmtCurrencyCompact(origCost, lang)}
                              </div>
                            </div>
                            <div className="text-center">
                              <div className="text-[var(--text-tertiary)]">{t('transferredOutLabel')}</div>
                              <div className="num mt-0.5 font-semibold text-[var(--brand)]">
                                {fmtCurrencyCompact(transferredOut, lang)}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-[var(--text-tertiary)]">{t('tailPositionLabel')}</div>
                              <div className="num mt-0.5 font-semibold text-[var(--text-primary)]">
                                {fmtCurrencyCompact(pos.marketValue, lang)}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {/* 前序阶段结转与中途分红披露（如中信期货 150万 -> 43万，体现账面回撤与中途已落袋净分红） */}
              {priorPhaseBreakdowns.map(({ pos, bd }) => (
                <div
                  key={`prior-${pos.productId}`}
                  className="kh-squircle overflow-hidden rounded-[11px] border border-[var(--border)] bg-[var(--surface-2)]/30"
                >
                  <div className="grid grid-cols-1 lg:grid-cols-[minmax(175px,0.92fr)_2.4fr]">
                    <div className="flex flex-col justify-center gap-1 px-4 py-3 lg:border-r lg:border-[var(--border-subtle)] bg-[var(--surface-2)]/45 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[0.82rem] text-[var(--text-secondary)]">
                          {localizePlatformName(pos.platform, lang)} ·{' '}
                          {localizeProductName(pos.productName, lang)}
                        </span>
                        <span className="kh-status-dot text-[var(--text-tertiary)]">
                          {tr(lang, '前序已结转', '前序已結轉', 'Rolled Over')}
                        </span>
                      </div>
                      <div className="text-[0.7rem] leading-snug text-[var(--text-tertiary)]">
                        {tr(
                          lang,
                          `前序阶段（${fmtCurrencyCompact(bd.priorPeakPrincipal, lang)}周期${bd.priorSpanLabel ? ` · ${bd.priorSpanLabel}` : ''}）`,
                          `前序階段（${fmtCurrencyCompact(bd.priorPeakPrincipal, lang)}週期${bd.priorSpanLabel ? ` · ${bd.priorSpanLabel}` : ''}）`,
                          `Prior Phases (${fmtCurrencyCompact(bd.priorPeakPrincipal, lang)}${bd.priorSpanLabel ? ` · ${bd.priorSpanLabel}` : ''})`
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col justify-center">
                      <div className="kh-branch-list">
                        {/* 上分支：前序本金结转与账面回撤 */}
                        <div className="kh-branch-item">
                          <div className="grid grid-cols-2 lg:grid-cols-[minmax(96px,0.85fr)_1fr_1fr_1.15fr] items-center gap-x-3 gap-y-2 py-2.5 pr-4">
                            <div className="col-span-2 lg:col-span-1 flex items-center gap-1.5">
                              <span className="h-1.5 w-1.5 rounded-full bg-[var(--text-tertiary)] shrink-0" />
                              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                                {tr(lang, '本金结转', '本金結轉', 'Rollover')}
                              </span>
                            </div>
                            <div className="num text-left lg:text-right min-w-0">
                              <div className="text-[0.8rem] text-[var(--text-secondary)]">
                                {fmtCurrency(bd.priorPeakPrincipal)}
                              </div>
                              <div className="text-[0.65rem] text-[var(--text-tertiary)]">
                                {tr(lang, '历史原投入', '歷史原投入', 'Orig. Capital')}
                              </div>
                            </div>
                            <div className="num text-right min-w-0">
                              <div className="text-[0.8rem] font-semibold text-[var(--text-primary)]">
                                {fmtCurrency(bd.priorAccountEndValue)}
                              </div>
                              <div className="text-[0.65rem] text-[var(--text-tertiary)]">
                                {tr(lang, '结转至当前阶段', '結轉至當前階段', 'Rolled Forward')}
                              </div>
                            </div>
                            <div className="num col-span-2 lg:col-span-1 text-left lg:text-right min-w-0">
                              <div className="text-xs font-semibold text-[var(--down)]">
                                {fmtCurrency(bd.priorAccountLoss)} (
                                {fmtSignedPct(bd.priorAccountLossRate)})
                              </div>
                              <div className="text-[0.66rem] text-[var(--text-tertiary)]">
                                {tr(lang, '账面本金回撤', '帳面本金回撤', 'Account Drawdown')}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* 下分支：前序中途已落袋净分红 */}
                        <div className="kh-branch-item border-t border-dashed border-[var(--border-subtle)]">
                          <div className="grid grid-cols-2 lg:grid-cols-[minmax(96px,0.85fr)_1fr_1fr_1.15fr] items-center gap-x-3 gap-y-2 py-2.5 pr-4">
                            <div className="col-span-2 lg:col-span-1 flex items-center gap-1.5">
                              <span className="h-1.5 w-1.5 rounded-full bg-[var(--up)] shrink-0" />
                              <span className="text-xs font-semibold text-[var(--up)]">
                                {tr(lang, '中途分红', '中途分紅', 'Interim Dist.')}
                              </span>
                            </div>
                            <div className="num text-left lg:text-right text-[0.7rem] text-[var(--text-tertiary)] min-w-0">
                              {bd.priorPhaseDetails
                                .filter((d) => d.ownerRetained > 0)
                                .map(
                                  (d) =>
                                    `${localizePhaseShortLabel(d, lang)} +${fmtCurrency(d.ownerRetained)}`
                                )
                                .join(' · ')}
                            </div>
                            <div className="num text-right min-w-0">
                              <div className="text-[0.84rem] font-bold text-[var(--up)]">
                                +{fmtCurrency(bd.priorRetained)}
                              </div>
                              <div className="text-[0.65rem] text-[var(--text-tertiary)]">
                                {tr(lang, '中途已落袋净留存', '中途已落袋淨留存', 'Interim Net Realized')}
                              </div>
                            </div>
                            <div className="num col-span-2 lg:col-span-1 text-left lg:text-right text-[0.68rem] text-[var(--text-tertiary)] min-w-0">
                              {tr(lang, '提取', '提取', 'Extracted')}{' '}
                              {fmtCurrency(bd.priorExtracted)} · {tr(lang, '分成', '分成', 'Fee')} -
                              {fmtCurrency(bd.priorCommission)}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* 淡色小字总和：计入中途分红后的前序实际净损益 */}
                      <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-2)]/55 px-4 py-2 text-[0.7rem] text-[var(--text-tertiary)] flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <span>
                          {tr(
                            lang,
                            `计入中途分红后前序加总：结转 ${fmtCurrency(bd.priorAccountEndValue)} + 中途分红 ${fmtCurrency(bd.priorRetained)} = `,
                            `計入中途分紅後前序加總：結轉 ${fmtCurrency(bd.priorAccountEndValue)} + 中途分紅 ${fmtCurrency(bd.priorRetained)} = `,
                            `Prior Subtotal (w/ Dist.): Rolled ${fmtCurrency(bd.priorAccountEndValue)} + Interim ${fmtCurrency(bd.priorRetained)} = `
                          )}
                          <span className="num font-medium text-[var(--text-secondary)]">
                            {fmtCurrency(bd.priorAccountEndValue + bd.priorRetained)}
                          </span>
                          {tr(
                            lang,
                            `（较账面回撤减亏 ${fmtCurrency(bd.priorRetained)}）`,
                            `（較帳面回撤減虧 ${fmtCurrency(bd.priorRetained)}）`,
                            ` (offsets ${fmtCurrency(bd.priorRetained)} of drawdown)`
                          )}
                        </span>
                        <span className="num">
                          {tr(lang, '前序净盈亏', '前序淨盈虧', 'Prior Net P&L')}{' '}
                          <span
                            className="font-medium"
                            style={{
                              color: bd.priorNetPnlWithDiv >= 0 ? 'var(--up)' : 'var(--down)',
                              opacity: 0.85,
                            }}
                          >
                            {bd.priorNetPnlWithDiv >= 0 ? '+' : ''}
                            {fmtCurrency(bd.priorNetPnlWithDiv)} (
                            {fmtSignedPct(bd.priorNetReturnWithDiv)})
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {/* 管理员预览横幅 */}
      {isAdminPreview && onReturnToAdmin && (
        <div
          className="no-print kh-squircle flex flex-wrap items-center justify-between gap-3 rounded-[12px] border px-4 py-2.5 text-xs"
          style={{
            borderColor: 'var(--brand-border)',
            background: 'var(--brand-soft)',
            color: 'var(--brand)',
          }}
        >
          <span className="font-semibold">
            {t('adminPreviewBanner')}: {localizeInvestorName(investor.name, lang)} (#{investor.id})
          </span>
          <button
            type="button"
            onClick={onReturnToAdmin}
            className="kh-btn kh-btn-primary kh-btn-sm"
          >
            <ArrowLeft size={13} />
            <span>{t('returnToAdmin')}</span>
          </button>
        </div>
      )}

      {/* 极简页头（不再套重复的独立白色卡片） */}
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[1.4rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-tight">
              {localizeInvestorName(investor.name, lang)}
            </h1>
            {isProtected ? (
              <span className="inline-flex items-center gap-1 rounded-[7px] bg-[var(--up-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--up)]">
                <ShieldCheck size={12} />
                {t('protectedProtocolBadge')} · {(investor.fixedRate! * 100).toFixed(2)}%
              </span>
            ) : (
              <span className="rounded-[7px] bg-[var(--brand-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand)]">
                {t('verifiedAccess')}
              </span>
            )}
            <span className="num text-xs text-[var(--text-tertiary)]">
              {t('investorIdLabel')} #{investor.id}
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-[var(--text-tertiary)]">
            <span className="inline-flex items-center gap-1">
              <Calendar size={12} />
              {t('snapshotLabel')}{' '}
              <strong className="num font-semibold text-[var(--text-secondary)]">
                {displaySnapshotDate}
              </strong>
            </span>
            <span>
              {t('investmentDays')}{' '}
              <strong className="num font-semibold text-[var(--text-secondary)]">
                {analytics.investmentDays} {t('daysUnit')}
              </strong>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowDailyReport(true)}
          className="kh-btn kh-btn-ghost border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--brand-border)] hover:text-[var(--brand)]"
        >
          <Printer size={14} />
          <span>{t('printReport')}</span>
        </button>
      </div>

      {/* 屏幕端分标签内容 */}
      <div className="no-print flex flex-col gap-6">
        {activeTab === 'overview' && (
          <>
            {isProtected ? (
              <>
                {/* 第一层：协议本金与固定利息核心指标条 */}
                <section className="kh-kpi-strip grid grid-cols-1 divide-y divide-[var(--border-subtle)] sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
                  <div className="p-5 sm:border-b sm:border-r xl:border-b-0 xl:border-r-0 border-[var(--border-subtle)]">
                    <div className="kh-label">{t('protectedPrincipal')}</div>
                    <div className="num mt-2 text-[1.6rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
                      {fmtCurrencyCompact(analytics.netInvested, lang)}
                    </div>
                    <div className="mt-2 text-xs font-medium text-[var(--up)]">
                      {t('protectedGuaranteeTag')}
                    </div>
                  </div>

                  <div className="p-5 sm:border-b xl:border-b-0 border-[var(--border-subtle)]">
                    <div className="kh-label">{t('protectedTotalEquity')}</div>
                    <div className="num mt-2 text-[1.6rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
                      {fmtCurrencyCompact(analytics.protectedTotalEquity, lang)}
                    </div>
                    <div className="num mt-2 text-xs font-semibold text-[var(--up)]">
                      +{fmtCurrencyExact(analytics.interest.totalAccrued)} (
                      {analytics.netInvested > 0
                        ? fmtSignedPct(analytics.interest.totalAccrued / analytics.netInvested)
                        : '+0.00%'}
                      )
                    </div>
                  </div>

                  <div className="p-5 sm:border-r xl:border-r-0 border-[var(--border-subtle)]">
                    <div className="kh-label">{t('fixedRate')}</div>
                    <div className="num mt-2 text-[1.6rem] font-extrabold tracking-[-0.02em] text-[var(--brand)] leading-none">
                      {(investor.fixedRate! * 100).toFixed(2)}%
                    </div>
                    <div className="num mt-2 text-xs text-[var(--text-tertiary)]">
                      {t('annualEarning')}{' '}
                      {fmtCurrencyCompact(analytics.netInvested * investor.fixedRate!, lang)}
                    </div>
                  </div>

                  <div className="p-5">
                    <div className="kh-label">
                      {t('accruedInterest')} /{' '}
                      {analytics.interest.unpaidBalance < 0
                        ? tr(lang, '已预付抵扣', '已預付抵扣', 'Prepaid Credit')
                        : t('unpaidInterest')}
                    </div>
                    <div className="num mt-2 text-[1.6rem] font-extrabold tracking-[-0.02em] text-[var(--up)] leading-none">
                      {fmtCurrencyExact(analytics.interest.totalAccrued)}
                    </div>
                    <div className="num mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--text-tertiary)]">
                      <span>
                        {t('paidInterest')} {fmtCurrency(analytics.interest.totalPaid)}
                      </span>
                      <span>·</span>
                      <span
                        className="font-semibold"
                        style={{
                          color:
                            analytics.interest.unpaidBalance > 0
                              ? 'var(--orange-500)'
                              : 'var(--up)',
                        }}
                      >
                        {analytics.interest.unpaidBalance < 0
                          ? `${tr(lang, '已预付抵扣', '已預付抵扣', 'Prepaid')} ${fmtCurrency(Math.abs(analytics.interest.unpaidBalance))}`
                          : `${t('unpaidInterest')} ${fmtCurrency(analytics.interest.unpaidBalance)}`}
                      </span>
                    </div>
                  </div>
                </section>

                {/* 保本固息收益走势与利率水平 */}
                <FixedIncomeVisualCard
                  fundFlow={investor.fundFlow}
                  fixedRate={investor.fixedRate!}
                  interestRecords={interestRecords}
                  interestSummary={analytics.interest}
                  netPrincipal={analytics.netInvested}
                  asOfDate={effectiveAsOf}
                  theme={theme}
                  lang={lang}
                  t={t}
                />

                {/* 中间独立披露模块：实际资金运作去向与当前留存全览（位于保本固息协议与底层策略披露之间） */}
                <CapitalJourneyCard
                  investor={investor}
                  analytics={analytics}
                  products={products}
                  profitRecords={profitRecords}
                  commissionRecords={commissionRecords}
                  lang={lang}
                />

                {/* 第二层透明披露分界区：视觉退居次级，清晰与保本权益区隔 */}
                <div className="mt-2 border-t border-[var(--border)] pt-6 flex flex-col gap-6">
                  <div className="max-w-3xl">
                    <h2 className="text-sm font-bold text-[var(--text-primary)]">
                      {t('underlyingDisclosureTitle')}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-tertiary)]">
                      {t('underlyingDisclosureDesc')}
                    </p>
                  </div>

                  {renderAllocationAndPositions()}

                  <NavComparisonCard
                    investor={investor}
                    products={products}
                    profitRecords={profitRecords}
                    benchmarks={benchmarks}
                    theme={theme}
                    lang={lang}
                    t={t}
                  />

                  <StrategyTransitionFlow
                    products={products}
                    profitRecords={profitRecords}
                    investorPositions={analytics.positions}
                    lang={lang}
                    t={t}
                  />
                </div>
              </>
            ) : (
              <>
                {/* 非演示实盘权益 / 总览账户：优先呈现「当前新阶段」主指标条，再以次级样式展示「全周期累计」 */}
                {!isDemo && runningPositions.length > 0 && (() => {
                  const isAgg = resolveInvestorRole(investor) === 'aggregate';
                  const stageCost = runningPositions.reduce((sum, pos) => {
                    const pa = productAnalyticsMap.get(pos.productId);
                    return sum + (isAgg && pa ? pa.currentPhaseInvested : pos.costBasis);
                  }, 0);
                  const stageVal = runningPositions.reduce((sum, pos) => sum + pos.marketValue, 0);
                  const stageRetained = runningPositions.reduce(
                    (sum, pos) => sum + investorStageRetainedFor(pos),
                    0
                  );
                  const stageDirectPnl = stageVal - stageCost;
                  const stagePnl = stageDirectPnl + stageRetained;
                  const stageRet = stageCost > 0 ? stagePnl / stageCost : 0;
                  const tailVal = archivedPositions.reduce((sum, pos) => sum + pos.marketValue, 0);
                  const cashVal = cashPositions.reduce((sum, pos) => sum + pos.marketValue, 0);
                  const breakdown = runningPositions
                    .map((pos) => {
                      const pa = productAnalyticsMap.get(pos.productId);
                      const c = isAgg && pa ? pa.currentPhaseInvested : pos.costBasis;
                      return `${localizeShortPlatform(pos.platform, lang)} ${fmtCurrencyCompact(c, lang)}`;
                    })
                    .join(' + ');

                  return (
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-[var(--brand)]" />
                          <span className="text-sm font-bold text-[var(--text-primary)]">
                            {tr(
                              lang,
                              '当前新阶段运行概览',
                              '當前新階段運行概覽',
                              'Current Operating Stage'
                            )}
                          </span>
                        </div>
                        <span className="text-xs text-[var(--text-tertiary)]">
                          {tr(
                            lang,
                            '仅统计当前在途主力策略（股票与已清盘基金当期投入为 ¥0）',
                            '僅統計當前在途主力策略（股票與已清盤基金當期投入為 ¥0）',
                            'Strictly active core strategies (equities & liquidated funds ¥0)'
                          )}
                        </span>
                      </div>
                      <section
                        className="kh-kpi-strip grid grid-cols-1 divide-y divide-[var(--border-subtle)] sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x"
                        style={{ borderColor: 'var(--brand-border)' }}
                      >
                        <div className="p-5 sm:border-b sm:border-r xl:border-b-0 xl:border-r-0 border-[var(--border-subtle)]">
                          <div className="kh-label">
                            {tr(lang, '当期主力投入', '當期主力投入', 'Current Stage Capital')}
                          </div>
                          <div className="num mt-2 text-[1.6rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
                            {fmtCurrencyCompact(stageCost, lang)}
                          </div>
                          <div className="num mt-2 text-xs text-[var(--text-tertiary)]">
                            {breakdown} · {tr(lang, '股票', '股票', 'Equities')} ¥0
                          </div>
                        </div>
                        <div className="p-5 sm:border-b xl:border-b-0 border-[var(--border-subtle)]">
                          <div className="kh-label">
                            {tr(lang, '当期最新估值', '當期最新估值', 'Current Stage Valuation')}
                          </div>
                          <div className="num mt-2 text-[1.6rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
                            {fmtCurrencyCompact(stageVal, lang)}
                          </div>
                          <div className="num mt-2 text-xs text-[var(--text-tertiary)]">
                            {tr(
                              lang,
                              `${runningPositions.length} 只主力策略在途运行`,
                              `${runningPositions.length} 隻主力策略在途運行`,
                              `${runningPositions.length} active core strategies`
                            )}
                          </div>
                        </div>
                        <div className="p-5 sm:border-r xl:border-r-0 border-[var(--border-subtle)]">
                          <div className="kh-label">
                            {tr(lang, '当期阶段收益', '當期階段收益', 'Current Stage P&L')}
                          </div>
                          <div className="mt-2 flex items-baseline gap-2">
                            <span
                              className="num text-[1.6rem] font-extrabold tracking-[-0.02em] leading-none"
                              style={{ color: stagePnl >= 0 ? 'var(--up)' : 'var(--down)' }}
                            >
                              {stagePnl >= 0 ? '+' : ''}
                              {fmtCurrencyCompact(stagePnl, lang)}
                            </span>
                            <span
                              className="num text-xs font-bold"
                              style={{ color: stageRet >= 0 ? 'var(--up)' : 'var(--down)' }}
                            >
                              {fmtSignedPct(stageRet)}
                            </span>
                          </div>
                          <div className="num mt-2 text-xs text-[var(--text-tertiary)]">
                            {stageRetained > 0
                              ? `${tr(lang, '市值差', '市值差', 'MTM')} ${stageDirectPnl >= 0 ? '+' : ''}${fmtCurrencyCompact(stageDirectPnl, lang)} · ${tr(lang, '已落袋', '已落袋', 'Realized')} +${fmtCurrencyCompact(stageRetained, lang)}`
                              : tr(
                                  lang,
                                  '不含历史已清盘及过往阶段损益',
                                  '不含歷史已清盤及過往階段損益',
                                  'Excl. liquidated & prior stage P&L'
                                )}
                          </div>
                        </div>
                        <div className="p-5">
                          <div className="kh-label">
                            {cashVal > 0
                              ? tr(lang, '现金备用与尾仓', '現金備用與尾倉', 'Cash Reserve & Tail')
                              : tr(lang, '历史遗留尾仓', '歷史遺留尾倉', 'Residual Legacy Tail')}
                          </div>
                          <div className="num mt-2 text-[1.6rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
                            {fmtCurrencyCompact(cashVal + tailVal, lang)}
                          </div>
                          <div className="num mt-2 text-xs text-[var(--text-tertiary)]">
                            {cashVal > 0
                              ? `${tr(lang, '现金备用', '現金備用', 'Cash')} ${fmtCurrencyCompact(cashVal, lang)}${tailVal > 0 ? ` + ${tr(lang, '尾仓', '尾倉', 'Tail')} ${fmtCurrencyCompact(tailVal, lang)}` : ''} · ${tr(lang, '总估值', '總估值', 'Total')} ${fmtCurrencyCompact(stageVal + cashVal + tailVal, lang)}`
                              : `${tr(lang, '含尾仓总估值', '含尾倉總估值', 'Total incl. tail')} ${fmtCurrencyCompact(stageVal + tailVal, lang)}`}
                          </div>
                        </div>
                      </section>
                    </div>
                  );
                })()}

                {/* 全周期累计（实盘账户作为次级浅底区隔，演示账户保持主指标条） */}
                <div className="flex flex-col gap-3">
                  {!isDemo && (
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--text-tertiary)]" />
                        <span className="text-xs font-bold text-[var(--text-secondary)]">
                          {tr(lang, '历史与全周期累计', '歷史與全週期累計', 'Historical & Full-Cycle Totals')}
                        </span>
                      </div>
                      <span className="text-xs text-[var(--text-tertiary)]">
                        {tr(
                          lang,
                          '汇总全部历史出资、已实现损益与在途总估值',
                          '彙總全部歷史出資、已實現損益與在途總估值',
                          'Aggregates all historical capital, realized P&L, and live equity'
                        )}
                      </span>
                    </div>
                  )}
                  <section
                    className={`kh-kpi-strip grid grid-cols-1 divide-y divide-[var(--border-subtle)] sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x ${
                      !isDemo ? 'bg-[var(--surface-2)]' : ''
                    }`}
                  >
                    <div className="p-5 sm:border-b sm:border-r xl:border-b-0 xl:border-r-0 border-[var(--border-subtle)]">
                      <div className="kh-label">{t('totalInvested')}</div>
                      <div className="num mt-2 text-[1.6rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
                        {fmtCurrencyCompact(analytics.netInvested, lang)}
                      </div>
                      <div className="num mt-2 text-xs text-[var(--text-tertiary)]">
                        {fmtCurrency(analytics.netInvested)}
                      </div>
                    </div>

                    <div className="p-5 sm:border-b xl:border-b-0 border-[var(--border-subtle)]">
                      <div className="kh-label">{t('latestValuation')}</div>
                      <div className="num mt-2 text-[1.6rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
                        {fmtCurrencyCompact(analytics.totalMarketValue, lang)}
                      </div>
                      <div
                        className="num mt-2 text-xs font-semibold"
                        style={{ color: analytics.totalPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
                      >
                        {analytics.totalPnl >= 0 ? '+' : ''}
                        {fmtCurrency(analytics.totalPnl)}
                      </div>
                    </div>

                    <div className="p-5 sm:border-r xl:border-r-0 border-[var(--border-subtle)]">
                      <div className="kh-label">{t('returnRate')}</div>
                      <div
                        className="num mt-2 text-[1.6rem] font-extrabold tracking-[-0.02em] leading-none"
                        style={{ color: analytics.returnRate >= 0 ? 'var(--up)' : 'var(--down)' }}
                      >
                        {fmtSignedPct(analytics.returnRate)}
                      </div>
                      <div className="mt-2 text-xs text-[var(--text-tertiary)] truncate">
                        {t('bestPosition')}{' '}
                        {analytics.bestPosition
                          ? localizeProductName(analytics.bestPosition.productName, lang)
                          : '-'}
                      </div>
                    </div>

                    <div className="p-5">
                      <div className="kh-label">
                        {t('realizedPnl')} / {t('unrealizedPnl')}
                      </div>
                      <div
                        className="num mt-2 text-[1.6rem] font-extrabold tracking-[-0.02em] leading-none"
                        style={{
                          color: analytics.totalRealizedPnl >= 0 ? 'var(--up)' : 'var(--down)',
                        }}
                      >
                        {analytics.totalRealizedPnl >= 0 ? '+' : ''}
                        {fmtCurrencyCompact(analytics.totalRealizedPnl, lang)}
                      </div>
                      <div className="num mt-2 text-xs text-[var(--text-tertiary)]">
                        {t('unrealizedPnl')}{' '}
                        {analytics.totalUnrealizedPnl >= 0 ? '+' : ''}
                        {fmtCurrencyCompact(analytics.totalUnrealizedPnl, lang)}
                      </div>
                    </div>
                  </section>
                </div>

                {!isDemo && (
                  <CapitalJourneyCard
                    investor={investor}
                    analytics={analytics}
                    products={products}
                    profitRecords={profitRecords}
                    commissionRecords={commissionRecords}
                    lang={lang}
                  />
                )}

                {isDemo ? (
                  <NineGridMatrix
                    analytics={analytics}
                    lang={lang}
                    t={t}
                    onInspectProduct={handleInspectProduct}
                  />
                ) : (
                  renderAllocationAndPositions()
                )}

                <NavComparisonCard
                  investor={investor}
                  products={products}
                  profitRecords={profitRecords}
                  benchmarks={benchmarks}
                  theme={theme}
                  lang={lang}
                  t={t}
                />

                {!isDemo && (
                  <StrategyTransitionFlow
                    products={products}
                    profitRecords={profitRecords}
                    investorPositions={analytics.positions}
                    lang={lang}
                    t={t}
                  />
                )}
              </>
            )}
          </>
        )}

        {activeTab === 'positions' && inspectProductId && (
          <ProductDetailView
            products={products}
            selectedProductId={inspectProductId}
            onSelectProduct={setInspectProductId}
            profitRecords={profitRecords}
            commissionRecords={commissionRecords}
            benchmarks={benchmarks}
            theme={theme}
            lang={lang}
            t={t}
            onBack={() => setInspectProductId(null)}
          />
        )}

        {activeTab === 'positions' && !inspectProductId && (
          <>
            {/* 持仓份额完整表格 */}
            <section className="kh-card p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="kh-section-title">{t('positionsTableTitle')}</h2>
                <p className="kh-section-sub">
                  {t('positionsTableSub')}
                  {isDemo
                    ? tr(
                        lang,
                        ' · 点击任意资产行查看历史净值、超额收益与分年度详情',
                        ' · 點擊任意資產列檢視歷史淨值、超額收益與分年度詳情',
                        ' · Click any asset row to view historical NAV, alpha, and annual breakdown'
                      )
                    : ''}
                </p>
              </div>
              {/* 桌面端完整数据表（在 1024px 下收拢次级列，避免横向溢出裁切） */}
              <div className="hidden md:block overflow-x-auto">
                <table className="kh-table">
                  <thead>
                    <tr>
                      <th>{t('productName')}</th>
                      <th className="hidden xl:table-cell">{t('status')}</th>
                      <th className="text-right">{t('shares')}</th>
                      <th className="hidden xl:table-cell text-right">{t('avgCostNav')}</th>
                      <th className="text-right">{t('latestUnitNav')}</th>
                      <th className="hidden 2xl:table-cell text-right">{t('cumulativeNav')}</th>
                      <th className="text-right">{t('marketValue')}</th>
                      <th className="text-right">{t('returnRate')}</th>
                      <th className="text-right">{t('maxDrawdown')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {runningPositions.map((pos) => {
                      const pa = productAnalyticsMap.get(pos.productId);
                      const bd = investorBreakdownFor(pos);
                      const st = statusMeta(pos.status);
                      const retained = bd?.currentRetained ?? 0;
                      const demoAlphaVsPort = isDemo ? pos.returnRate - analytics.returnRate : null;
                      return (
                        <tr
                          key={pos.productId}
                          onClick={() => setInspectProductId(pos.productId)}
                          className="cursor-pointer group"
                        >
                          <td>
                            <div className="flex items-center gap-1 font-semibold text-[var(--text-primary)] group-hover:text-[var(--brand)] transition-colors">
                              <span>{localizeProductName(pos.productName, lang)}</span>
                              <ArrowUpRight
                                size={12}
                                className="shrink-0 opacity-35 group-hover:opacity-100 transition-opacity"
                              />
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-tertiary)]">
                              <span>{localizePlatformName(pos.platform, lang)}</span>
                              <span>·</span>
                              <span>{catLabel(pos.category)}</span>
                              <span
                                className="xl:hidden kh-status-dot text-[0.68rem]"
                                style={{ color: st.color }}
                              >
                                {st.label}
                              </span>
                            </div>
                          </td>
                          <td className="hidden xl:table-cell">
                            <span className="kh-status-dot" style={{ color: st.color }}>
                              {st.label}
                            </span>
                          </td>
                          <td className="num text-right">{fmtShares(pos.shares)}</td>
                          <td className="hidden xl:table-cell num text-right text-[var(--text-secondary)]">
                            {fmtNav(pos.avgCostNav)}
                          </td>
                          <td className="num text-right font-semibold">
                            {fmtNav(pa?.displayUnitNav ?? pos.latestUnitNav)}
                          </td>
                          <td className="hidden 2xl:table-cell num text-right text-[var(--text-secondary)]">
                            {fmtNav(
                              pa && pa.totalExtractedProfit > 0
                                ? pa.latestCumulativeNav
                                : (pa?.displayUnitNav ?? pos.latestCumulativeNav)
                            )}
                          </td>
                          <td className="num text-right font-semibold">
                            <div>{fmtCurrency(pos.marketValue)}</div>
                            {retained > 0 && (
                              <div className="text-[0.66rem] font-semibold text-[var(--up)]">
                                {tr(lang, '另落袋', '另落袋', '+ Realized')} +{fmtCurrency(retained)}
                              </div>
                            )}
                          </td>
                          <td
                            className="num text-right font-bold"
                            style={{
                              color:
                                (retained > 0 && bd ? bd.currentCombinedReturn : pos.returnRate) >=
                                0
                                  ? 'var(--up)'
                                  : 'var(--down)',
                            }}
                          >
                            <div>
                              {fmtSignedPct(
                                retained > 0 && bd ? bd.currentCombinedReturn : pos.returnRate
                              )}
                            </div>
                            {retained > 0 && (
                              <div className="text-[0.66rem] font-normal text-[var(--text-tertiary)]">
                                {tr(lang, '含当期落袋', '含當期落袋', 'Incl. Realized')}
                              </div>
                            )}
                            {demoAlphaVsPort != null && (
                              <div
                                className="text-[0.66rem] font-medium"
                                style={{
                                  color:
                                    demoAlphaVsPort >= 0 ? 'var(--up)' : 'var(--text-tertiary)',
                                }}
                              >
                                {tr(lang, '超额', '超額', 'Alpha')} {fmtSignedPct(demoAlphaVsPort)}
                              </div>
                            )}
                          </td>
                          <td className="num text-right text-[var(--text-secondary)]">
                            <div>-{fmtPct(pa?.currentPhaseMaxDrawdown ?? 0)}</div>
                            {pa?.currentPhase && (
                              <div className="text-[0.66rem] text-[var(--text-tertiary)]">
                                {pa.currentPhaseDrawdownIsNotional
                                  ? t('currentPhaseNotionalTag')
                                  : t('currentPhaseTag')}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* 移动端卡片列表（零横向截断，完整呈现市值、收益、份额、净值与回撤） */}
              <div className="flex flex-col gap-2.5 md:hidden">
                {runningPositions.map((pos) => {
                  const pa = productAnalyticsMap.get(pos.productId);
                  const bd = investorBreakdownFor(pos);
                  const st = statusMeta(pos.status);
                  const retained = bd?.currentRetained ?? 0;
                  const demoAlphaVsPort = isDemo ? pos.returnRate - analytics.returnRate : null;
                  const effRet = retained > 0 && bd ? bd.currentCombinedReturn : pos.returnRate;
                  return (
                    <button
                      key={`mob-${pos.productId}`}
                      type="button"
                      onClick={() => setInspectProductId(pos.productId)}
                      className="kh-subcard flex w-full flex-col gap-2.5 p-3.5 text-left transition-colors hover:border-[var(--brand-border)] cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[0.86rem] font-bold text-[var(--text-primary)] leading-snug">
                              {localizeProductName(pos.productName, lang)}
                            </span>
                            <span className="kh-status-dot text-[0.68rem]" style={{ color: st.color }}>
                              {st.label}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[0.7rem] text-[var(--text-tertiary)]">
                            {localizePlatformName(pos.platform, lang)} · {catLabel(pos.category)}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="num text-[0.9rem] font-bold text-[var(--text-primary)]">
                            {fmtCurrency(pos.marketValue)}
                          </div>
                          <div
                            className="num text-xs font-bold"
                            style={{ color: effRet >= 0 ? 'var(--up)' : 'var(--down)' }}
                          >
                            {fmtSignedPct(effRet)}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-2 text-[0.7rem]">
                        <div className="min-w-0">
                          <div className="text-[var(--text-tertiary)]">{t('shares')}</div>
                          <div className="num mt-0.5 font-semibold text-[var(--text-primary)]">
                            {fmtShares(pos.shares)}
                          </div>
                        </div>
                        <div className="min-w-0 text-center">
                          <div className="text-[var(--text-tertiary)]">{t('latestUnitNav')}</div>
                          <div className="num mt-0.5 font-semibold text-[var(--text-primary)]">
                            {fmtNav(pa?.displayUnitNav ?? pos.latestUnitNav)}
                          </div>
                        </div>
                        <div className="min-w-0 text-right">
                          <div className="text-[var(--text-tertiary)]">{t('maxDrawdown')}</div>
                          <div className="num mt-0.5 font-semibold text-[var(--text-secondary)]">
                            -{fmtPct(pa?.currentPhaseMaxDrawdown ?? 0)}
                          </div>
                        </div>
                      </div>

                      {(retained > 0 || demoAlphaVsPort != null) && (
                        <div className="num flex flex-wrap items-center justify-between gap-2 text-[0.68rem]">
                          {retained > 0 && (
                            <span className="font-semibold text-[var(--up)]">
                              {tr(lang, '另落袋', '另落袋', '+ Realized')} +{fmtCurrency(retained)}
                            </span>
                          )}
                          {demoAlphaVsPort != null && (
                            <span
                              style={{
                                color: demoAlphaVsPort >= 0 ? 'var(--up)' : 'var(--text-tertiary)',
                              }}
                            >
                              {tr(lang, '相对组合超额', '相對組合超額', 'Alpha vs. Portfolio')}{' '}
                              {fmtSignedPct(demoAlphaVsPort)}
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* 银行现金备用金留存（持仓明细页） */}
              {cashPositions.length > 0 && (
                <div className="mt-4 flex flex-col gap-2">
                  {cashPositions.map((cpos) => (
                    <button
                      key={`pos-cash-${cpos.productId}`}
                      type="button"
                      onClick={() => setInspectProductId(cpos.productId)}
                      className="kh-squircle flex w-full flex-wrap items-center justify-between gap-2.5 rounded-[11px] border border-[var(--brand-border)] bg-[var(--brand-soft)]/50 px-4 py-3 text-left text-xs transition-colors hover:bg-[var(--brand-soft)] cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="h-2 w-2 rounded-full bg-[var(--brand)] shrink-0" />
                        <span className="font-bold text-[var(--text-primary)]">
                          {localizePlatformName(cpos.platform, lang)} ·{' '}
                          {localizeProductName(cpos.productName, lang)}
                        </span>
                        <span className="kh-squircle rounded-[6px] bg-[var(--surface)] px-2 py-0.5 text-[0.68rem] font-semibold text-[var(--brand)]">
                          {tr(lang, '现金备用 · 非风险仓位', '現金備用 · 非風險倉位', 'Cash Reserve · Non-Risk')}
                        </span>
                        <span className="text-[0.7rem] text-[var(--text-tertiary)]">
                          {tr(
                            lang,
                            '12/28 由中信期货阶段三结清转入，不计入风险策略波动',
                            '12/28 由中信期貨階段三結清轉入，不計入風險策略波動',
                            'Transferred Dec 28 from CITIC Phase 3 settlement'
                          )}
                        </span>
                      </div>
                      <div className="num flex items-center gap-2 shrink-0">
                        <span className="text-[0.7rem] text-[var(--text-tertiary)]">
                          {cpos.latestValueDate || '-'}
                        </span>
                        <strong className="text-sm font-extrabold text-[var(--text-primary)]">
                          {fmtCurrency(cpos.marketValue)}
                        </strong>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* 已清盘 / 近乎封盘历史策略归档表（中信期货 + 招商银行基金 + 东方财富股票） */}
              {archivedPositions.length > 0 && (
                <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
                  <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-secondary)]">
                      {t('closedArchiveTitle')}
                    </span>
                    <span className="text-[0.72rem] text-[var(--text-tertiary)]">
                      {t('closedArchiveSub')}
                    </span>
                  </div>
                  <div className="hidden md:block overflow-x-auto">
                    <table className="kh-table">
                      <thead>
                        <tr>
                          <th>{t('productName')}</th>
                          <th>{t('status')}</th>
                          <th>{t('closedDateLabel')}</th>
                          <th className="text-right">{t('costBasis')}</th>
                          <th className="text-right">{t('transferredOutLabel')}</th>
                          <th className="text-right">{t('tailPositionLabel')}</th>
                          <th className="text-right">{t('realizedPnlLabel')}</th>
                          <th className="text-right">{t('returnRate')}</th>
                          <th>{t('rotationRedirectedTo')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {archivedPositions.map((pos) => {
                          const st = statusMeta(pos.status);
                          const { prod, targetProd, origCost, transferredOut, pnl, ret, retainedProfit } =
                            archivedRowMetrics(pos);
                          return (
                            <tr
                              key={pos.productId}
                              onClick={() => setInspectProductId(pos.productId)}
                              className="cursor-pointer group"
                            >
                              <td>
                                <div className="font-semibold text-[var(--text-secondary)] group-hover:text-[var(--brand)]">
                                  {localizeProductName(pos.productName, lang)}
                                </div>
                                <div className="text-xs text-[var(--text-tertiary)]">
                                  {localizePlatformName(pos.platform, lang)}
                                </div>
                              </td>
                              <td>
                                <span className="kh-status-dot" style={{ color: st.color }}>
                                  {st.label}
                                </span>
                              </td>
                              <td className="num text-xs text-[var(--text-secondary)]">
                                {prod?.closedAt || pos.latestValueDate || '-'}
                              </td>
                              <td className="num text-right text-[var(--text-secondary)]">
                                {fmtCurrency(origCost)}
                              </td>
                              <td className="num text-right font-semibold text-[var(--brand)]">
                                {fmtCurrency(transferredOut)}
                              </td>
                              <td className="num text-right text-[var(--text-primary)]">
                                {fmtCurrency(pos.marketValue)}
                              </td>
                              <td
                                className="num text-right font-bold"
                                style={{ color: pnl >= 0 ? 'var(--up)' : 'var(--down)' }}
                              >
                                <div>
                                  {pnl >= 0 ? '+' : ''}
                                  {fmtCurrency(pnl)}
                                </div>
                                {retainedProfit > 0 && (
                                  <div className="text-[0.66rem] font-medium text-[var(--up)]">
                                    {tr(lang, '另落袋', '另落袋', '+ Realized')} +
                                    {fmtCurrencyCompact(retainedProfit, lang)}
                                  </div>
                                )}
                              </td>
                              <td
                                className="num text-right font-bold"
                                style={{ color: ret >= 0 ? 'var(--up)' : 'var(--down)' }}
                              >
                                {fmtSignedPct(ret)}
                              </td>
                              <td className="text-xs font-medium text-[var(--brand)]">
                                {targetProd
                                  ? `→ ${localizePlatformName(targetProd.platform, lang)} · ${localizeProductName(targetProd.name, lang)}`
                                  : '-'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* 移动端已清盘 / 尾仓归档卡片 */}
                  <div className="flex flex-col gap-2.5 md:hidden">
                    {archivedPositions.map((pos) => {
                      const st = statusMeta(pos.status);
                      const { prod, targetProd, origCost, transferredOut, pnl, ret, retainedProfit } =
                        archivedRowMetrics(pos);
                      return (
                        <button
                          key={`pos-mob-arch-${pos.productId}`}
                          type="button"
                          onClick={() => setInspectProductId(pos.productId)}
                          className="kh-subcard flex w-full flex-col gap-2 p-3.5 text-left transition-colors hover:border-[var(--brand-border)] cursor-pointer"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-bold text-[var(--text-secondary)]">
                                  {localizeProductName(pos.productName, lang)}
                                </span>
                                <span className="kh-status-dot text-[0.68rem]" style={{ color: st.color }}>
                                  {st.label}
                                </span>
                              </div>
                              <div className="num mt-0.5 text-[0.68rem] text-[var(--text-tertiary)]">
                                {localizePlatformName(pos.platform, lang)} ·{' '}
                                {prod?.closedAt || pos.latestValueDate || '-'}
                              </div>
                            </div>
                            <div className="num shrink-0 text-right">
                              <div
                                className="text-xs font-bold"
                                style={{ color: pnl >= 0 ? 'var(--up)' : 'var(--down)' }}
                              >
                                {pnl >= 0 ? '+' : ''}
                                {fmtCurrency(pnl)}
                              </div>
                              <div
                                className="text-[0.68rem] font-semibold"
                                style={{ color: ret >= 0 ? 'var(--up)' : 'var(--down)' }}
                              >
                                {fmtSignedPct(ret)}
                              </div>
                              {retainedProfit > 0 && (
                                <div className="text-[0.64rem] font-medium text-[var(--up)]">
                                  {tr(lang, '另落袋', '另落袋', '+ Realized')} +
                                  {fmtCurrencyCompact(retainedProfit, lang)}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-2 text-[0.68rem]">
                            <div>
                              <div className="text-[var(--text-tertiary)]">{t('costBasis')}</div>
                              <div className="num mt-0.5 font-medium text-[var(--text-secondary)]">
                                {fmtCurrencyCompact(origCost, lang)}
                              </div>
                            </div>
                            <div className="text-center">
                              <div className="text-[var(--text-tertiary)]">{t('transferredOutLabel')}</div>
                              <div className="num mt-0.5 font-semibold text-[var(--brand)]">
                                {fmtCurrencyCompact(transferredOut, lang)}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-[var(--text-tertiary)]">{t('tailPositionLabel')}</div>
                              <div className="num mt-0.5 font-semibold text-[var(--text-primary)]">
                                {fmtCurrencyCompact(pos.marketValue, lang)}
                              </div>
                            </div>
                          </div>
                          {targetProd && (
                            <div className="text-[0.68rem] font-medium text-[var(--brand)]">
                              {t('rotationRedirectedTo')} → {localizePlatformName(targetProd.platform, lang)} ·{' '}
                              {localizeProductName(targetProd.name, lang)}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* 各产品净值与基准对比（默认聚焦大视图，可切全部展开） */}
            {chartablePositions.length > 0 && (
              <section className="kh-card p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="kh-section-title">{t('productNavTrendTitle')}</h2>
                    <p className="kh-section-sub">{t('navCompareSub')}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isDemo && (
                      <div className="kh-segmented">
                        {(
                          [
                            {
                              mode: 'nineGridEqual' as const,
                              label: tr(lang, '对比组合', '對比組合', 'vs 9-Box'),
                            },
                            {
                              mode: 'hs300' as const,
                              label: tr(lang, '对比沪深300', '對比滬深300', 'vs CSI 300'),
                            },
                            {
                              mode: 'categoryPeer' as const,
                              label: tr(lang, '对比同类', '對比同類', 'vs Peers'),
                            },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.mode}
                            type="button"
                            onClick={() => setDemoBenchMode(opt.mode)}
                            className={`kh-segmented-btn ${demoBenchMode === opt.mode ? 'is-active' : ''}`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                    {chartablePositions.length > 1 && (
                      <div className="kh-segmented">
                        <button
                          type="button"
                          onClick={() => setPosChartLayout('focus')}
                          className={`kh-segmented-btn ${posChartLayout === 'focus' ? 'is-active' : ''}`}
                        >
                          {lang === 'en' ? 'Focus' : lang === 'zh-hant' ? '聚焦視圖' : '聚焦视图'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPosChartLayout('grid')}
                          className={`kh-segmented-btn ${posChartLayout === 'grid' ? 'is-active' : ''}`}
                        >
                          {lang === 'en' ? 'Compare All' : lang === 'zh-hant' ? '全部展開' : '全部展开'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {posChartLayout === 'focus' && activeFocusedPos ? (
                  <div className="flex flex-col gap-5">
                    <div
                      className={`grid grid-cols-1 gap-2.5 sm:grid-cols-2 ${
                        isDemo ? 'md:grid-cols-3' : 'xl:grid-cols-4'
                      }`}
                    >
                      {chartablePositions.map((pos) => {
                        const pa = productAnalyticsMap.get(pos.productId)!;
                        const active = pos.productId === activeFocusedPos.productId;
                        const st = statusMeta(pos.status);
                        const demoAlpha = isDemo ? pos.returnRate - analytics.returnRate : null;
                        return (
                          <button
                            key={pos.productId}
                            type="button"
                            onClick={() => setFocusedPosId(pos.productId)}
                            className="kh-squircle flex flex-col gap-1.5 rounded-[11px] border p-3.5 text-left transition-all cursor-pointer"
                            style={{
                              background: active ? 'var(--brand-soft)' : 'var(--surface-2)',
                              borderColor: active ? 'var(--brand-border)' : 'var(--border-subtle)',
                            }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="truncate text-[0.82rem] font-bold"
                                style={{ color: active ? 'var(--brand)' : 'var(--text-primary)' }}
                              >
                                {localizePlatformName(pos.platform, lang)} ·{' '}
                                {localizeProductName(pos.productName, lang)}
                              </span>
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ background: st.color }}
                              />
                            </div>
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="num text-xs font-semibold text-[var(--text-secondary)]">
                                {fmtNav(pa.displayUnitNav)}
                                {demoAlpha != null && (
                                  <span
                                    className="ml-1.5 text-[0.68rem] font-normal"
                                    style={{
                                      color:
                                        demoAlpha >= 0 ? 'var(--up)' : 'var(--text-tertiary)',
                                    }}
                                  >
                                    {tr(lang, '超额', '超額', 'α')} {fmtSignedPct(demoAlpha)}
                                  </span>
                                )}
                              </span>
                              <span
                                className="num text-xs font-bold"
                                style={{
                                  color: pa.displayReturn >= 0 ? 'var(--up)' : 'var(--down)',
                                }}
                              >
                                {fmtSignedPct(pa.displayReturn)}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {(() => {
                      const pos = activeFocusedPos;
                      const prod = products.find((p) => p.id === pos.productId)!;
                      const pa = productAnalyticsMap.get(pos.productId)!;
                      const idx = chartablePositions.findIndex(
                        (p) => p.productId === pos.productId
                      );
                      const demoYears = prod.demo ? deriveDemoAnnualPhases(pa.navSeries) : [];
                      const activePhaseId =
                        posPhaseFilters[prod.id] ?? (prod.demo ? 'all' : prod.phases[0]?.id || 'all');
                      let seriesPts = pa.navSeries;
                      if (prod.demo && activePhaseId !== 'all') {
                        const yPh = demoYears.find((y) => y.id === activePhaseId);
                        if (yPh) seriesPts = yPh.navPoints;
                      } else if (activePhaseId !== 'all') {
                        const ph = prod.phases.find((p) => p.id === activePhaseId);
                        if (ph) {
                          seriesPts = seriesPts.filter((pt) => {
                            if (ph.startDate && pt.date < ph.startDate) return false;
                            if (ph.endDate && pt.date > ph.endDate) return false;
                            return true;
                          });
                        }
                      }
                      const resolved = prod.demo
                        ? resolveDemoBenchmark(prod, products, demoBenchMode, lang)
                        : resolveProductBenchmark(prod, products, benchmarks, t);
                      const sortedBench = [...resolved.data].sort((a, b) =>
                        a.date.localeCompare(b.date)
                      );
                      const exactMap = new Map(sortedBench.map((b) => [b.date, b.value]));
                      const notionalMap = new Map(
                        (prod.notionalNavHistory || []).map((n) => [n.date, n.value])
                      );
                      const chartPts: NavChartPoint[] = seriesPts.map((pt) => ({
                        date: pt.date,
                        primary: pt.displayNav,
                        notional: notionalMap.get(pt.date) ?? null,
                        cumulative: null,
                        benchmark: alignBenchmarkValue(
                          sortedBench,
                          exactMap,
                          pt.date,
                          resolved.exactOnly
                        ),
                      }));
                      const pal = getChartPalette(theme);
                      const primaryColor = pal.series[Math.max(0, idx) % pal.series.length];
                      const phLabel = (ph: { label: string; labelHant?: string; labelEn?: string }) =>
                        lang === 'en'
                          ? ph.labelEn || ph.label
                          : lang === 'zh-hant'
                            ? ph.labelHant || ph.label
                            : ph.label;
                      const selectablePhases = prod.demo ? demoYears : prod.phases;

                      return (
                        <div className="flex flex-col gap-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[var(--text-primary)]">
                              {localizePlatformName(pos.platform, lang)} ·{' '}
                              {localizeProductName(pos.productName, lang)}
                            </span>
                            <div className="flex items-center gap-2">
                              {selectablePhases.length > 0 && (
                                <select
                                  className="kh-input h-8 text-xs w-auto max-w-[220px]"
                                  value={activePhaseId}
                                  onChange={(e) =>
                                    setPosPhaseFilters((prev) => ({
                                      ...prev,
                                      [prod.id]: e.target.value,
                                    }))
                                  }
                                >
                                  <option value="all">{t('allPhases')}</option>
                                  {selectablePhases.map((ph) => (
                                    <option key={ph.id} value={ph.id}>
                                      {phLabel(ph)}
                                    </option>
                                  ))}
                                </select>
                              )}
                              <button
                                type="button"
                                onClick={() => setInspectProductId(prod.id)}
                                className="kh-btn kh-btn-ghost kh-btn-sm"
                              >
                                <span>{t('viewDetail')}</span>
                                <ArrowUpRight size={13} />
                              </button>
                            </div>
                          </div>

                          <PremiumNavChart
                            key={`${pos.productId}-${activePhaseId}-${prod.demo ? demoBenchMode : 'real'}`}
                            points={chartPts}
                            primaryLabel={localizeProductName(pos.productName, lang)}
                            benchmarkLabel={resolved.label || undefined}
                            benchmarkDetail={resolved.detail}
                            excessLabel={t('excessReturn')}
                            navModeLabel={t('navViewMode')}
                            maxDrawdownLabel={t('maxDrawdown')}
                            theme={theme}
                            lang={lang}
                            primaryColor={primaryColor}
                            height={300}
                            showRangePills
                            showZoom={chartPts.length > 60}
                          />
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                    {chartablePositions.map((pos, idx) => {
                      const prod = products.find((p) => p.id === pos.productId)!;
                      const pa = productAnalyticsMap.get(pos.productId)!;
                      const demoYears = prod.demo ? deriveDemoAnnualPhases(pa.navSeries) : [];
                      const activePhaseId =
                        posPhaseFilters[prod.id] ?? (prod.demo ? 'all' : prod.phases[0]?.id || 'all');
                      let seriesPts = pa.navSeries;
                      if (prod.demo && activePhaseId !== 'all') {
                        const yPh = demoYears.find((y) => y.id === activePhaseId);
                        if (yPh) seriesPts = yPh.navPoints;
                      } else if (activePhaseId !== 'all') {
                        const ph = prod.phases.find((p) => p.id === activePhaseId);
                        if (ph) {
                          seriesPts = seriesPts.filter((pt) => {
                            if (ph.startDate && pt.date < ph.startDate) return false;
                            if (ph.endDate && pt.date > ph.endDate) return false;
                            return true;
                          });
                        }
                      }
                      const resolved = prod.demo
                        ? resolveDemoBenchmark(prod, products, demoBenchMode, lang)
                        : resolveProductBenchmark(prod, products, benchmarks, t);
                      const sortedBench = [...resolved.data].sort((a, b) =>
                        a.date.localeCompare(b.date)
                      );
                      const exactMap = new Map(sortedBench.map((b) => [b.date, b.value]));
                      const notionalMap = new Map(
                        (prod.notionalNavHistory || []).map((n) => [n.date, n.value])
                      );
                      const chartPts: NavChartPoint[] = seriesPts.map((pt) => ({
                        date: pt.date,
                        primary: pt.displayNav,
                        notional: notionalMap.get(pt.date) ?? null,
                        cumulative: null,
                        benchmark: alignBenchmarkValue(
                          sortedBench,
                          exactMap,
                          pt.date,
                          resolved.exactOnly
                        ),
                      }));
                      const pal = getChartPalette(theme);
                      const primaryColor = pal.series[idx % pal.series.length];
                      const phLabel = (ph: { label: string; labelHant?: string; labelEn?: string }) =>
                        lang === 'en'
                          ? ph.labelEn || ph.label
                          : lang === 'zh-hant'
                            ? ph.labelHant || ph.label
                            : ph.label;
                      const selectablePhases = prod.demo ? demoYears : prod.phases;

                      return (
                        <div
                          key={pos.productId}
                          className="kh-subcard flex flex-col gap-3 p-4 sm:p-5 bg-[var(--surface)]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[var(--text-primary)]">
                              {localizePlatformName(pos.platform, lang)} ·{' '}
                              {localizeProductName(pos.productName, lang)}
                            </span>
                            <div className="flex items-center gap-2">
                              {selectablePhases.length > 0 && (
                                <select
                                  className="kh-input h-8 text-xs w-auto max-w-[180px]"
                                  value={activePhaseId}
                                  onChange={(e) =>
                                    setPosPhaseFilters((prev) => ({
                                      ...prev,
                                      [prod.id]: e.target.value,
                                    }))
                                  }
                                >
                                  <option value="all">{t('allPhases')}</option>
                                  {selectablePhases.map((ph) => (
                                    <option key={ph.id} value={ph.id}>
                                      {phLabel(ph)}
                                    </option>
                                  ))}
                                </select>
                              )}
                              <button
                                type="button"
                                onClick={() => setInspectProductId(prod.id)}
                                className="kh-btn kh-btn-ghost kh-btn-sm"
                              >
                                <ArrowUpRight size={13} />
                              </button>
                            </div>
                          </div>
                          <PremiumNavChart
                            key={`${pos.productId}-${activePhaseId}-${prod.demo ? demoBenchMode : 'real'}`}
                            points={chartPts}
                            primaryLabel={localizeProductName(pos.productName, lang)}
                            benchmarkLabel={resolved.label || undefined}
                            benchmarkDetail={resolved.detail}
                            excessLabel={t('excessReturn')}
                            navModeLabel={t('navViewMode')}
                            maxDrawdownLabel={t('maxDrawdown')}
                            theme={theme}
                            lang={lang}
                            primaryColor={primaryColor}
                            height={230}
                            showRangePills
                            compact
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* 份额申赎台账 */}
            <section className="kh-card p-5 sm:p-6">
              <h2 className="mb-4 kh-section-title">{t('lotHistoryTitle')}</h2>
              <div className="hidden sm:block overflow-x-auto">
                <table className="kh-table">
                  <thead>
                    <tr>
                      <th>{t('date')}</th>
                      <th>{t('productName')}</th>
                      <th>{t('type')}</th>
                      <th className="text-right">{t('amount')}</th>
                      <th className="text-right">{t('tradeNav')}</th>
                      <th className="text-right">{t('tradeShares')}</th>
                      <th>{t('note')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...investor.positionLots]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((lot) => {
                        const prod = products.find((p) => p.id === lot.productId);
                        return (
                          <tr key={lot.id}>
                            <td className="num text-xs text-[var(--text-secondary)]">{lot.date}</td>
                            <td className="font-semibold">
                              {prod ? localizeProductName(prod.name, lang) : lot.productId}
                            </td>
                            <td>
                              <span
                                className="kh-status-dot"
                                style={{
                                  color: lot.type === 'subscribe' ? 'var(--up)' : 'var(--down)',
                                }}
                              >
                                {lot.type === 'subscribe' ? t('subscribe') : t('redeem')}
                              </span>
                            </td>
                            <td className="num text-right">{fmtCurrency(lot.amount)}</td>
                            <td className="num text-right text-[var(--text-secondary)]">
                              {fmtNav(lot.unitNav)}
                            </td>
                            <td className="num text-right">
                              {lot.type === 'subscribe' ? '+' : '-'}
                              {fmtShares(lot.shares)}
                            </td>
                            <td className="text-xs text-[var(--text-secondary)]">
                              {localizeCommonNote(lot.note, lang) || '-'}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              {/* 移动端申赎记录卡片 */}
              <div className="flex flex-col gap-2.5 sm:hidden">
                {[...investor.positionLots]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((lot) => {
                    const prod = products.find((p) => p.id === lot.productId);
                    return (
                      <div key={`mob-lot-${lot.id}`} className="kh-subcard p-3.5 flex flex-col gap-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-[var(--text-primary)]">
                                {prod ? localizeProductName(prod.name, lang) : lot.productId}
                              </span>
                              <span
                                className="kh-status-dot text-[0.68rem]"
                                style={{
                                  color: lot.type === 'subscribe' ? 'var(--up)' : 'var(--down)',
                                }}
                              >
                                {lot.type === 'subscribe' ? t('subscribe') : t('redeem')}
                              </span>
                            </div>
                            <div className="num mt-0.5 text-[0.68rem] text-[var(--text-tertiary)]">
                              {lot.date}
                            </div>
                          </div>
                          <div className="num shrink-0 text-right">
                            <div className="text-xs font-bold text-[var(--text-primary)]">
                              {fmtCurrency(lot.amount)}
                            </div>
                            <div className="text-[0.68rem] text-[var(--text-secondary)]">
                              {lot.type === 'subscribe' ? '+' : '-'}
                              {fmtShares(lot.shares)} @ {fmtNav(lot.unitNav)}
                            </div>
                          </div>
                        </div>
                        {lot.note && (
                          <div className="text-[0.7rem] text-[var(--text-tertiary)]">
                            {localizeCommonNote(lot.note, lang)}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </section>
          </>
        )}

        {activeTab === 'interest' && (
          <>
            {/* 固定利息汇总指标条 */}
            <section className="kh-kpi-strip grid grid-cols-1 divide-y divide-[var(--border-subtle)] sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
              <div className="p-5 sm:border-b sm:border-r xl:border-b-0 xl:border-r-0 border-[var(--border-subtle)]">
                <div className="kh-label">{t('fixedRate')}</div>
                <div className="num mt-2 text-2xl font-extrabold text-[var(--brand)] leading-none">
                  {investor.fixedRate != null ? `${(investor.fixedRate * 100).toFixed(2)}%` : '-'}
                </div>
              </div>
              <div className="p-5 sm:border-b xl:border-b-0 border-[var(--border-subtle)]">
                <div className="kh-label">{t('accruedInterest')}</div>
                <div className="num mt-2 text-2xl font-extrabold text-[var(--text-primary)] leading-none">
                  {fmtCurrencyExact(analytics.interest.totalAccrued)}
                </div>
              </div>
              <div className="p-5 sm:border-r xl:border-r-0 border-[var(--border-subtle)]">
                <div className="kh-label">{t('paidInterest')}</div>
                <div className="num mt-2 text-2xl font-extrabold text-[var(--up)] leading-none">
                  {fmtCurrencyExact(analytics.interest.totalPaid)}
                </div>
              </div>
              <div className="p-5">
                <div className="kh-label">
                  {analytics.interest.unpaidBalance < 0
                    ? tr(lang, '已预付抵扣', '已預付抵扣', 'Prepaid Credit')
                    : t('unpaidInterest')}
                </div>
                <div
                  className="num mt-2 text-2xl font-extrabold leading-none"
                  style={{
                    color:
                      analytics.interest.unpaidBalance > 0 ? 'var(--orange-500)' : 'var(--up)',
                  }}
                >
                  {fmtCurrencyExact(
                    analytics.interest.unpaidBalance < 0
                      ? Math.abs(analytics.interest.unpaidBalance)
                      : analytics.interest.unpaidBalance
                  )}
                </div>
                {analytics.interest.unpaidBalance < 0 && (
                  <div className="mt-1.5 text-[0.7rem] text-[var(--text-tertiary)]">
                    {tr(
                      lang,
                      '可抵扣后续利息或提前核减额度',
                      '可抵扣後續利息或提前核減額度',
                      'Offsets future interest or principal'
                    )}
                  </div>
                )}
              </div>
            </section>

            {investor.fixedRate != null && investor.fixedRate > 0 && (
              <FixedIncomeVisualCard
                fundFlow={investor.fundFlow}
                fixedRate={investor.fixedRate}
                interestRecords={interestRecords}
                interestSummary={analytics.interest}
                netPrincipal={analytics.netInvested}
                asOfDate={effectiveAsOf}
                theme={theme}
                lang={lang}
                t={t}
              />
            )}

            {analytics.interest.segments.length > 0 && (
              <section className="kh-card p-5 sm:p-6">
                <h2 className="kh-section-title">{t('interestSegmentsTitle')}</h2>
                <p className="kh-section-sub">{t('interestSegmentsSub')}</p>
                <div className="mt-4 hidden sm:block overflow-x-auto">
                  <table className="kh-table">
                    <thead>
                      <tr>
                        <th>{t('segmentRange')}</th>
                        <th className="text-right">{t('segmentDays')}</th>
                        <th className="text-right">{t('segmentPrincipal')}</th>
                        <th className="text-right">{t('fixedRate')}</th>
                        <th className="text-right">{t('segmentInterest')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.interest.segments.map((seg, idx) => (
                        <tr key={`${seg.startDate}-${idx}`}>
                          <td className="num text-xs text-[var(--text-secondary)]">
                            {seg.startDate} ~ {seg.endDate}
                          </td>
                          <td className="num text-right">{seg.days}</td>
                          <td className="num text-right">{fmtCurrency(seg.principal)}</td>
                          <td className="num text-right text-[var(--text-secondary)]">
                            {(seg.rate * 100).toFixed(2)}%
                          </td>
                          <td className="num text-right font-semibold text-[var(--up)]">
                            {fmtCurrencyExact(seg.interest)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* 移动端分段计息卡片 */}
                <div className="mt-4 flex flex-col gap-2.5 sm:hidden">
                  {analytics.interest.segments.map((seg, idx) => (
                    <div key={`mob-seg-${seg.startDate}-${idx}`} className="kh-subcard p-3.5 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="num text-xs font-semibold text-[var(--text-primary)]">
                          {seg.startDate} ~ {seg.endDate}
                        </span>
                        <span className="num text-xs font-bold text-[var(--up)]">
                          +{fmtCurrencyExact(seg.interest)}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-2 text-[0.68rem]">
                        <div>
                          <div className="text-[var(--text-tertiary)]">{t('segmentPrincipal')}</div>
                          <div className="num mt-0.5 font-semibold text-[var(--text-primary)]">
                            {fmtCurrencyCompact(seg.principal, lang)}
                          </div>
                        </div>
                        <div className="text-center">
                          <div className="text-[var(--text-tertiary)]">{t('segmentDays')}</div>
                          <div className="num mt-0.5 font-semibold text-[var(--text-secondary)]">
                            {seg.days} {t('daysUnit')}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[var(--text-tertiary)]">{t('fixedRate')}</div>
                          <div className="num mt-0.5 font-semibold text-[var(--brand)]">
                            {(seg.rate * 100).toFixed(2)}%
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {interestRecords.length > 0 && (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <section className="kh-card p-5 sm:p-6">
                  <h2 className="mb-3 kh-section-title">{t('interestTrendTitle')}</h2>
                  {countedInterestRecords.length > 0 ? (
                    <EChartBox option={interestChartOption} height={240} />
                  ) : (
                    <div className="py-12 text-center text-sm text-[var(--text-tertiary)]">
                      {t('noData')}
                    </div>
                  )}
                </section>

                <section className="kh-card p-5 sm:p-6">
                  <div className="mb-3">
                    <h2 className="kh-section-title">{t('interestRecordsTitle')}</h2>
                    {excludedInterestCount > 0 && (
                      <p className="mt-1 text-xs text-[var(--text-tertiary)]">
                        {tr(
                          lang,
                          `含 ${excludedInterestCount} 笔代持转付留痕，不计入累计已发利息与待结差额`,
                          `含 ${excludedInterestCount} 筆代持轉付留痕，不計入累計已發利息與待結差額`,
                          `Includes ${excludedInterestCount} pass-through transfer(s), excluded from paid & unpaid interest`
                        )}
                      </p>
                    )}
                  </div>
                  <div className="hidden sm:block max-h-[260px] overflow-auto">
                    <table className="kh-table">
                      <thead>
                        <tr>
                          <th>{t('date')}</th>
                          <th>{t('platform')}</th>
                          <th className="text-right">{t('amount')}</th>
                          <th>{t('note')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...interestRecords]
                          .sort((a, b) => b.date.localeCompare(a.date))
                          .map((r) => {
                            const isExcluded = !isCountedInterestRecord(r);
                            return (
                              <tr key={r.id} className={isExcluded ? 'opacity-80' : undefined}>
                                <td className="num text-xs text-[var(--text-secondary)]">{r.date}</td>
                                <td className="text-xs">{localizePlatformName(r.platform, lang)}</td>
                                <td
                                  className={`num text-right text-xs font-semibold ${
                                    isExcluded ? 'text-[var(--text-tertiary)]' : 'text-[var(--up)]'
                                  }`}
                                >
                                  {isExcluded ? fmtCurrency(r.amount) : `+${fmtCurrency(r.amount)}`}
                                </td>
                                <td className="text-xs text-[var(--text-secondary)]">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {isExcluded && (
                                      <span className="inline-flex items-center rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface-3)] px-1.5 py-0.5 text-[0.66rem] font-semibold text-[var(--text-secondary)] kh-squircle">
                                        {tr(
                                          lang,
                                          '代持转付 · 不计入利息',
                                          '代持轉付 · 不計入利息',
                                          'Pass-Through · Excl. Interest'
                                        )}
                                      </span>
                                    )}
                                    <span>{localizeCommonNote(r.note, lang) || (isExcluded ? '' : '-')}</span>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex max-h-[300px] flex-col gap-2 overflow-y-auto sm:hidden">
                    {[...interestRecords]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((r) => {
                        const isExcluded = !isCountedInterestRecord(r);
                        return (
                          <div
                            key={`mob-int-${r.id}`}
                            className={`kh-subcard p-3 flex flex-col gap-1 ${isExcluded ? 'opacity-85' : ''}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="num text-xs font-semibold text-[var(--text-primary)]">
                                  {r.date}
                                </span>
                                {isExcluded && (
                                  <span className="inline-flex items-center rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface-3)] px-1.5 py-0.5 text-[0.64rem] font-semibold text-[var(--text-secondary)] kh-squircle">
                                    {tr(
                                      lang,
                                      '代持转付 · 不计入利息',
                                      '代持轉付 · 不計入利息',
                                      'Pass-Through · Excl. Interest'
                                    )}
                                  </span>
                                )}
                              </div>
                              <span
                                className={`num whitespace-nowrap text-xs font-bold ${
                                  isExcluded ? 'text-[var(--text-tertiary)]' : 'text-[var(--up)]'
                                }`}
                              >
                                {isExcluded ? fmtCurrency(r.amount) : `+${fmtCurrency(r.amount)}`}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-1 text-[0.7rem] text-[var(--text-tertiary)]">
                              <span>{localizePlatformName(r.platform, lang)}</span>
                              {r.note && (
                                <span className="text-[var(--text-secondary)]">
                                  {localizeCommonNote(r.note, lang)}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </section>
              </div>
            )}

            <section className="kh-card p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="kh-section-title">{t('fundFlowTitle')}</h2>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <span className="inline-flex items-baseline gap-1.5 text-[var(--up)] font-semibold">
                    <span>{t('totalDeposit')}</span>
                    <span className="num whitespace-nowrap">+{fmtCurrency(analytics.totalDeposits)}</span>
                  </span>
                  <span className="inline-flex items-baseline gap-1.5 text-[var(--down)] font-semibold">
                    <span>{t('totalWithdrawal')}</span>
                    <span className="num whitespace-nowrap">-{fmtCurrency(analytics.totalWithdrawals)}</span>
                  </span>
                </div>
              </div>
              <div className="hidden sm:block overflow-x-auto">
                <table className="kh-table">
                  <thead>
                    <tr>
                      <th>{t('date')}</th>
                      <th>{t('type')}</th>
                      <th className="text-right">{t('amount')}</th>
                      <th>{t('note')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...investor.fundFlow]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((f) => (
                        <tr key={f.id}>
                          <td className="num text-xs text-[var(--text-secondary)]">{f.date}</td>
                          <td>
                            <span
                              className="kh-status-dot"
                              style={{ color: f.type === 'deposit' ? 'var(--up)' : 'var(--down)' }}
                            >
                              {f.type === 'deposit' ? t('deposit') : t('withdrawal')}
                            </span>
                          </td>
                          <td
                            className="num text-right font-semibold"
                            style={{ color: f.type === 'deposit' ? 'var(--up)' : 'var(--down)' }}
                          >
                            {f.type === 'deposit' ? '+' : '-'}
                            {fmtCurrency(f.amount)}
                          </td>
                          <td className="text-xs text-[var(--text-secondary)]">
                            {localizeCommonNote(f.note, lang) || '-'}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              {/* 移动端出入金卡片 */}
              <div className="flex flex-col gap-2.5 sm:hidden">
                {[...investor.fundFlow]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((f) => (
                    <div key={`mob-ff-${f.id}`} className="kh-subcard p-3.5 flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="kh-status-dot text-xs"
                            style={{ color: f.type === 'deposit' ? 'var(--up)' : 'var(--down)' }}
                          >
                            {f.type === 'deposit' ? t('deposit') : t('withdrawal')}
                          </span>
                          <span className="num text-[0.72rem] text-[var(--text-tertiary)]">
                            {f.date}
                          </span>
                        </div>
                        <span
                          className="num whitespace-nowrap text-xs font-bold"
                          style={{ color: f.type === 'deposit' ? 'var(--up)' : 'var(--down)' }}
                        >
                          {f.type === 'deposit' ? '+' : '-'}
                          {fmtCurrency(f.amount)}
                        </span>
                      </div>
                      {f.note && (
                        <div className="text-xs text-[var(--text-secondary)]">
                          {localizeCommonNote(f.note, lang)}
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            </section>
          </>
        )}

        {activeTab === 'notices' && (
          <section className="kh-card p-5 sm:p-6">
            <h2 className="kh-section-title">{t('noticesTitle')}</h2>
            <p className="kh-section-sub">{t('noticesSub')}</p>
            <div className="mt-5 flex flex-col divide-y divide-[var(--border-subtle)]">
              {investor.notices.length > 0 ? (
                [...investor.notices]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((n, idx) => (
                    <article key={n.id || idx} className="py-4 first:pt-1 last:pb-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-3">
                        <h3 className="text-sm font-bold text-[var(--text-primary)]">
                          {localizeCommonNote(n.title, lang)}
                        </h3>
                        <span className="num text-xs text-[var(--text-tertiary)]">{n.date}</span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap">
                        {localizeCommonNote(n.detail, lang)}
                      </p>
                    </article>
                  ))
              ) : (
                <div className="py-10 text-center text-sm text-[var(--text-tertiary)]">
                  {t('noNotices')}
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* 专用 A4 矢量打印报表 */}
      <article className="print-only text-[#0f172a]">
        <div className="border-b-2 border-[#0f172a] pb-3 mb-5 flex items-end justify-between">
          <div>
            <div className="text-lg font-extrabold">
              {t('brandName')} · {t('reportTitle')}
            </div>
            <div className="text-xs text-[#475569] mt-1">
              {investor.name} (#{investor.id}) · {t('snapshotLabel')}:{' '}
              {displaySnapshotDate}
            </div>
          </div>
          <div className="num text-xs text-[#475569]">
            {t('reportGeneratedAt')}: {todayIso()}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-3 mb-5">
          <div className="border border-[#cbd5e1] rounded-lg p-3">
            <div className="text-[11px] text-[#64748b]">
              {isProtected ? t('protectedPrincipal') : t('totalInvested')}
            </div>
            <div className="num text-base font-bold mt-1">{fmtCurrency(analytics.netInvested)}</div>
          </div>
          <div className="border border-[#cbd5e1] rounded-lg p-3">
            <div className="text-[11px] text-[#64748b]">
              {isProtected ? t('protectedTotalEquity') : t('latestValuation')}
            </div>
            <div className="num text-base font-bold mt-1">
              {fmtCurrency(isProtected ? analytics.protectedTotalEquity : analytics.totalMarketValue)}
            </div>
          </div>
          <div className="border border-[#cbd5e1] rounded-lg p-3">
            <div className="text-[11px] text-[#64748b]">
              {isProtected ? t('accruedInterest') : t('totalPnl')}
            </div>
            <div className="num text-base font-bold mt-1">
              {isProtected
                ? `+${fmtCurrencyExact(analytics.interest.totalAccrued)}`
                : `${analytics.totalPnl >= 0 ? '+' : ''}${fmtCurrency(analytics.totalPnl)}`}
            </div>
          </div>
          <div className="border border-[#cbd5e1] rounded-lg p-3">
            <div className="text-[11px] text-[#64748b]">
              {isProtected ? t('fixedRate') : t('returnRate')}
            </div>
            <div className="num text-base font-bold mt-1">
              {isProtected
                ? `${(investor.fixedRate! * 100).toFixed(2)}%`
                : fmtSignedPct(analytics.returnRate)}
            </div>
          </div>
        </div>

        <h3 className="text-sm font-bold mb-2">
          {isProtected ? t('underlyingDisclosureTitle') : t('positionsTableTitle')}
        </h3>
        <table className="kh-table mb-5 border border-[#cbd5e1]">
          <thead>
            <tr>
              <th>{t('productName')}</th>
              <th>{t('status')}</th>
              <th className="text-right">{t('shares')}</th>
              <th className="text-right">{t('latestUnitNav')}</th>
              <th className="text-right">{t('costBasis')}</th>
              <th className="text-right">{t('marketValue')}</th>
              <th className="text-right">{t('returnRate')}</th>
            </tr>
          </thead>
          <tbody>
            {analytics.positions.map((p) => {
              const arch = p.isClosed ? archivedRowMetrics(p) : null;
              return (
                <tr key={p.productId}>
                  <td>
                    {p.platform ? `${localizePlatformName(p.platform, lang)} · ` : ''}
                    {localizeProductName(p.productName, lang)}
                  </td>
                  <td>{statusMeta(p.status).label}</td>
                  <td className="num text-right">{fmtShares(p.shares)}</td>
                  <td className="num text-right">{fmtNav(p.latestUnitNav)}</td>
                  <td className="num text-right">
                    {fmtCurrency(arch ? arch.origCost : p.costBasis)}
                  </td>
                  <td className="num text-right">{fmtCurrency(p.marketValue)}</td>
                  <td className="num text-right">
                    {fmtSignedPct(arch ? arch.ret : p.returnRate)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {analytics.interest.segments.length > 0 && (
          <div className="print-break-avoid mb-5">
            <h3 className="text-sm font-bold mb-2">
              {t('interestSegmentsTitle')} ({t('accruedInterest')}:{' '}
              {fmtCurrencyExact(analytics.interest.totalAccrued)} / {t('paidInterest')}:{' '}
              {fmtCurrencyExact(analytics.interest.totalPaid)})
            </h3>
            <table className="kh-table border border-[#cbd5e1]">
              <thead>
                <tr>
                  <th>{t('segmentRange')}</th>
                  <th className="text-right">{t('segmentDays')}</th>
                  <th className="text-right">{t('segmentPrincipal')}</th>
                  <th className="text-right">{t('segmentInterest')}</th>
                </tr>
              </thead>
              <tbody>
                {analytics.interest.segments.map((s, idx) => (
                  <tr key={idx}>
                    <td className="num">
                      {s.startDate} ~ {s.endDate}
                    </td>
                    <td className="num text-right">{s.days}</td>
                    <td className="num text-right">{fmtCurrency(s.principal)}</td>
                    <td className="num text-right">{fmtCurrencyExact(s.interest)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="mt-6 border-t border-[#cbd5e1] pt-3 text-[11px] text-[#64748b]">
          {t('reportDisclaimer')}
        </p>
      </article>

      {showDailyReport && (
        <ReportPreviewModal
          mode="daily"
          slice={slice}
          lang={lang}
          onClose={() => setShowDailyReport(false)}
        />
      )}
    </div>
  );
}
