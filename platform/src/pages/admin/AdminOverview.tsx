import { useMemo, useState } from 'react';
import { ArrowUpRight, Bell, FileText, ShieldCheck } from 'lucide-react';
import type { EChartsCoreOption } from 'echarts/core';
import { EChartBox, getChartPalette } from '../../components/EChartBox';
import { PremiumNavChart, type NavChartPoint } from '../../components/PremiumNavChart';
import { StrategyTransitionFlow } from '../../components/StrategyTransitionFlow';
import { ReportPreviewModal } from '../../components/ReportPreviewModal';
import { alignBenchmarkValue, resolveProductBenchmark } from '../investor/NavComparisonCard';
import {
  computePlatformSummary,
  computeProductAnalytics,
  computeProductStageBreakdown,
  fmtCurrency,
  fmtCurrencyCompact,
  fmtCurrencyExact,
  fmtNav,
  fmtPct,
  fmtSignedPct,
  visibleRealProducts,
  type ProductStageBreakdown,
} from '../../core/finance';
import { isCountedInterestRecord, type PlatformDataV2, type ProductStatus } from '../../core/schema';
import type { I18nKey, Lang } from '../../i18n/dict';
import {
  localizeCommonNote,
  localizeInvestorName,
  localizeManagerName,
  localizePhaseShortLabel,
  localizePlatformName,
  localizeProductName,
  localizeShortPlatform,
  tr,
} from '../../i18n/localize';

interface AdminOverviewProps {
  data: PlatformDataV2;
  theme: 'light' | 'dark';
  lang: Lang;
  t: (key: I18nKey, params?: Record<string, string | number>) => string;
  onInspectProduct?: (productId: string) => void;
  onOpenDailyReportSettings?: () => void;
}

export function AdminOverview({
  data,
  theme,
  lang,
  t,
  onInspectProduct,
  onOpenDailyReportSettings,
}: AdminOverviewProps) {
  const [subTab, setSubTab] = useState<'assets' | 'profit'>('assets');
  const [chartLayout, setChartLayout] = useState<'focus' | 'grid'>('focus');
  const [phaseFilters, setPhaseFilters] = useState<Record<string, string>>({});
  const [showWeeklyReport, setShowWeeklyReport] = useState(false);

  const countedInterestCount = useMemo(
    () => data.interestRecords.filter(isCountedInterestRecord).length,
    [data.interestRecords]
  );
  const excludedInterestCount = data.interestRecords.length - countedInterestCount;

  const summary = useMemo(() => computePlatformSummary(data), [data]);
  const riskProducts = useMemo(
    () =>
      visibleRealProducts(data.products).filter(
        (p) => !p.excludeFromRiskTotal && p.category !== 'cash'
      ),
    [data.products]
  );

  const cashProducts = useMemo(
    () =>
      visibleRealProducts(data.products).filter(
        (p) => (p.excludeFromRiskTotal || p.category === 'cash') && p.status !== 'closed'
      ),
    [data.products]
  );

  const productStats = useMemo(
    () =>
      riskProducts.map((p) => ({
        product: p,
        analytics: computeProductAnalytics(p, data.profitRecords),
      })),
    [riskProducts, data.profitRecords]
  );

  const cashProductStats = useMemo(
    () =>
      cashProducts.map((p) => ({
        product: p,
        analytics: computeProductAnalytics(p, data.profitRecords),
      })),
    [cashProducts, data.profitRecords]
  );

  // 当前新阶段在途主力策略（不含已清盘基金与近乎封盘的东方财富股票）
  const runningProductStats = useMemo(
    () => productStats.filter((s) => !s.analytics.isClosed && !s.analytics.isWindingDown),
    [productStats]
  );

  // 历史退出与封盘归档（已清盘策略在前，东方财富股票在后）
  const archivedProductStats = useMemo(
    () => [
      ...productStats.filter((s) => s.analytics.isClosed),
      ...productStats.filter((s) => s.analytics.isWindingDown),
    ],
    [productStats]
  );

  // 资产配置分布保留全部有市值的账户（含银行现金备用金与东方财富遗留尾仓），确保与总管理资产一致
  const nonZeroMarketStats = useMemo(
    () =>
      [
        ...productStats.filter((s) => !s.analytics.isClosed && s.analytics.latestValue > 0),
        ...cashProductStats.filter((s) => s.analytics.latestValue > 0),
      ].sort((a, b) => b.analytics.latestValue - a.analytics.latestValue),
    [productStats, cashProductStats]
  );

  const stageItemMap = useMemo(
    () => new Map(summary.currentStage.items.map((item) => [item.productId, item])),
    [summary.currentStage.items]
  );

  const stageBreakdownMap = useMemo(() => {
    const m = new Map<string, ProductStageBreakdown>();
    for (const { product, analytics } of productStats) {
      m.set(
        product.id,
        computeProductStageBreakdown(
          product,
          analytics,
          data.profitRecords,
          data.commissionRecords,
          1
        )
      );
    }
    return m;
  }, [productStats, data.profitRecords, data.commissionRecords]);

  const priorPhaseItems = useMemo(
    () =>
      productStats
        .map(({ product, analytics }) => ({
          product,
          analytics,
          bd: stageBreakdownMap.get(product.id),
        }))
        .filter(
          (
            item
          ): item is {
            product: (typeof productStats)[number]['product'];
            analytics: (typeof productStats)[number]['analytics'];
            bd: ProductStageBreakdown;
          } => Boolean(item.bd && item.bd.hasPriorPhaseHistory)
        ),
    [productStats, stageBreakdownMap]
  );

  const orderedChartStats = useMemo(
    () =>
      [...runningProductStats, ...archivedProductStats].filter(
        (s) => s.analytics.navSeries.length > 0
      ),
    [runningProductStats, archivedProductStats]
  );

  const [focusedProductId, setFocusedProductId] = useState<string>(
    () => orderedChartStats[0]?.product.id || ''
  );

  const focusedItem =
    orderedChartStats.find((s) => s.product.id === focusedProductId) || orderedChartStats[0] || null;

  const statusMeta = (status: ProductStatus) => {
    if (status === 'closed') {
      return { label: t('statusClosed'), color: 'var(--down)' };
    }
    if (status === 'winding_down') {
      return { label: t('statusWindingDown'), color: 'var(--warn)' };
    }
    return { label: t('statusActive'), color: 'var(--up)' };
  };

  const pieSlices = useMemo(() => {
    const pal = getChartPalette(theme);
    const total = nonZeroMarketStats.reduce((sum, s) => sum + s.analytics.latestValue, 0);
    return nonZeroMarketStats.map((s, idx) => ({
      id: s.product.id,
      name: s.product.platform
        ? `${localizePlatformName(s.product.platform, lang)} · ${localizeProductName(s.product.name, lang)}`
        : localizeProductName(s.product.name, lang),
      value: Math.round(s.analytics.latestValue),
      pct: total > 0 ? (s.analytics.latestValue / total) * 100 : 0,
      color: pal.series[idx % pal.series.length],
    }));
  }, [lang, nonZeroMarketStats, theme]);

  const pieOption: EChartsCoreOption = useMemo(() => {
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
          data: pieSlices.map((s) => ({
            name: s.name,
            value: s.value,
            itemStyle: { color: s.color },
          })),
        },
      ],
    };
  }, [pieSlices, theme]);

  const phaseLabel = (ph: { label: string; labelHant?: string; labelEn?: string }) =>
    lang === 'en' ? ph.labelEn || ph.label : lang === 'zh-hant' ? ph.labelHant || ph.label : ph.label;

  const buildChartPayload = (item: (typeof orderedChartStats)[number], idx: number) => {
    const { product, analytics } = item;
    // 默认选中当前最新阶段（按起始日期排最后的一期）
    const defaultPhId = analytics.currentPhase?.id || 'all';
    const activePhaseId = phaseFilters[product.id] ?? defaultPhId;
    let seriesPts = analytics.navSeries;
    if (activePhaseId !== 'all') {
      const ph = product.phases.find((p) => p.id === activePhaseId);
      if (ph) {
        seriesPts = seriesPts.filter((pt) => {
          if (ph.startDate && pt.date < ph.startDate) return false;
          if (ph.endDate && pt.date > ph.endDate) return false;
          return true;
        });
      }
    }
    const resolved = resolveProductBenchmark(product, data.products, data.benchmarks, t);
    const sortedBench = [...resolved.data].sort((a, b) => a.date.localeCompare(b.date));
    const exactMap = new Map(sortedBench.map((b) => [b.date, b.value]));
    const notionalMap = new Map((product.notionalNavHistory || []).map((n) => [n.date, n.value]));

    const chartPts: NavChartPoint[] = seriesPts.map((pt) => ({
      date: pt.date,
      primary: pt.displayNav,
      notional: notionalMap.get(pt.date) ?? null,
      cumulative: null,
      benchmark: alignBenchmarkValue(sortedBench, exactMap, pt.date, resolved.exactOnly),
    }));

    const pal = getChartPalette(theme);
    const primaryColor = pal.series[idx % pal.series.length];
    return { activePhaseId, resolved, chartPts, primaryColor };
  };

  const { currentStage } = summary;
  const stageBreakdownText = currentStage.items
    .map((it) => `${localizeShortPlatform(it.platform, lang)} ${fmtCurrencyCompact(it.invested, lang)}`)
    .join(' + ');

  return (
    <div className="flex flex-col gap-6">
      {/* 顶部标题与子页切换 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[1.35rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-tight">
            {t('navAdminOverview')}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-tertiary)]">
            {t('snapshotLabel')}{' '}
            <span className="num font-semibold text-[var(--text-secondary)]">
              {data.snapshotDate}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenDailyReportSettings && (
            <button
              type="button"
              onClick={onOpenDailyReportSettings}
              className="kh-btn kh-btn-ghost kh-btn-sm border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--brand-border)] hover:text-[var(--brand)]"
            >
              <Bell size={14} />
              <span>
                {tr(
                  lang,
                  `日报微信推送 (${(data.settings.reportSubscriptions?.dailyInvestorIds ?? ['007', '001', '002']).filter((id) => data.investors.some((inv) => !inv.demo && inv.id === id)).length})`,
                  `日報微信推送 (${(data.settings.reportSubscriptions?.dailyInvestorIds ?? ['007', '001', '002']).filter((id) => data.investors.some((inv) => !inv.demo && inv.id === id)).length})`,
                  `Daily Push (${(data.settings.reportSubscriptions?.dailyInvestorIds ?? ['007', '001', '002']).filter((id) => data.investors.some((inv) => !inv.demo && inv.id === id)).length})`
                )}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowWeeklyReport(true)}
            className="kh-btn kh-btn-ghost kh-btn-sm border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--brand-border)] hover:text-[var(--brand)]"
          >
            <FileText size={14} />
            <span>{t('weeklyReportBtn')}</span>
          </button>

          <div className="kh-segmented">
            <button
              type="button"
              onClick={() => setSubTab('assets')}
              className={`kh-segmented-btn ${subTab === 'assets' ? 'is-active' : ''}`}
            >
              {t('currentAssetsTab')}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('profit')}
              className={`kh-segmented-btn ${subTab === 'profit' ? 'is-active' : ''}`}
            >
              {t('historyProfitTab')}
            </button>
          </div>
        </div>
      </div>

      {subTab === 'assets' ? (
        <>
          {/* ═══════════════════════════════════════════════════════
              第一层：当前运行阶段（主力新阶段投入、估值与净值表现）
             ═══════════════════════════════════════════════════════ */}
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="h-2 w-2 rounded-full bg-[var(--brand)]" />
                <h2 className="text-[0.95rem] font-bold tracking-tight text-[var(--text-primary)]">
                  {lang === 'en'
                    ? 'Current Operating Stage'
                    : lang === 'zh-hant'
                      ? '當前新階段運行概覽'
                      : '当前新阶段运行概览'}
                </h2>
              </div>
              <span className="text-xs text-[var(--text-tertiary)]">
                {lang === 'en'
                  ? 'Strictly active current-phase strategies (liquidated & wound-down positions separated below)'
                  : lang === 'zh-hant'
                    ? '僅核算當前主力新階段資金（股票與已清盤基金當期投入為 ¥0，單獨列於下方歷史總帳）'
                    : '仅核算当前主力新阶段资金（股票与已清盘基金当期投入为 ¥0，单独列于下方历史总账）'}
              </span>
            </div>

            {/* 当前阶段 4 栏细线核心 KPI 条 */}
            <section
              className="kh-kpi-strip grid grid-cols-1 divide-y divide-[var(--border-subtle)] sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x"
              style={{ borderColor: 'var(--brand-border)' }}
            >
              <div className="p-5 sm:border-b sm:border-r xl:border-b-0 xl:border-r-0 border-[var(--border-subtle)]">
                <div className="kh-label">{tr(lang, '当期主力投入', '當期主力投入', 'Current Stage Capital')}</div>
                <div className="num mt-2 text-[1.65rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
                  {fmtCurrencyCompact(currentStage.totalInvested, lang)}
                </div>
                <div className="num mt-2 text-[0.72rem] text-[var(--text-tertiary)]">
                  {stageBreakdownText} · {tr(lang, '股票', '股票', 'Equities')} ¥0
                </div>
              </div>

              <div className="p-5 sm:border-b xl:border-b-0 border-[var(--border-subtle)]">
                <div className="kh-label">{tr(lang, '当期最新估值', '當期最新估值', 'Current Stage Valuation')}</div>
                <div className="num mt-2 text-[1.65rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
                  {fmtCurrencyCompact(currentStage.totalValuation, lang)}
                </div>
                <div className="num mt-2 text-[0.72rem] text-[var(--text-tertiary)]">
                  {currentStage.items
                    .map(
                      (it) =>
                        `${localizeShortPlatform(it.platform, lang)} ${fmtCurrencyCompact(it.latestValue, lang)}`
                    )
                    .join(' + ')}
                </div>
              </div>

              <div className="p-5 sm:border-r xl:border-r-0 border-[var(--border-subtle)]">
                <div className="kh-label">{tr(lang, '当期阶段盈亏', '當期階段盈虧', 'Current Stage P&L')}</div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span
                    className="num text-[1.65rem] font-extrabold tracking-[-0.02em] leading-none"
                    style={{
                      color: currentStage.totalStagePnl >= 0 ? 'var(--up)' : 'var(--down)',
                    }}
                  >
                    {currentStage.totalStagePnl >= 0 ? '+' : ''}
                    {fmtCurrencyCompact(currentStage.totalStagePnl, lang)}
                  </span>
                  <span
                    className="num text-xs font-bold"
                    style={{
                      color: currentStage.totalStageReturn >= 0 ? 'var(--up)' : 'var(--down)',
                    }}
                  >
                    {fmtSignedPct(currentStage.totalStageReturn)}
                  </span>
                </div>
                <div className="num mt-2 text-[0.72rem] text-[var(--text-tertiary)]">
                  {tr(lang, '市值差', '市值差', 'MTM')} {currentStage.directMarketPnl >= 0 ? '+' : ''}
                  {fmtCurrencyCompact(currentStage.directMarketPnl, lang)}
                  {currentStage.totalRetainedProfit > 0
                    ? ` · ${tr(lang, '含落袋留存', '含落袋留存', 'Incl. Realized')} +${fmtCurrencyCompact(currentStage.totalRetainedProfit, lang)}`
                    : ''}
                </div>
              </div>

              <div className="p-5">
                <div className="kh-label">
                  {t('totalAum')}
                  {summary.cashReserveValue > 0
                    ? tr(lang, '（含现金备用与尾仓）', '（含現金備用與尾倉）', ' (Incl. Cash & Tail)')
                    : tr(lang, '（含历史尾仓）', '（含歷史尾倉）', ' (Incl. Residual Tail)')}
                </div>
                <div className="num mt-2 text-[1.65rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
                  {fmtCurrencyCompact(summary.totalAum, lang)}
                </div>
                <div className="num mt-2 text-[0.72rem] text-[var(--text-tertiary)]">
                  {tr(lang, '当期主力', '當期主力', 'Core Stage')}{' '}
                  {fmtCurrencyCompact(currentStage.totalValuation, lang)}
                  {summary.cashReserveValue > 0
                    ? ` + ${tr(lang, '现金备用', '現金備用', 'Cash')} ${fmtCurrencyCompact(summary.cashReserveValue, lang)}`
                    : ''}
                  {currentStage.legacyTailValue > 0
                    ? ` + ${tr(lang, '股票尾仓', '股票尾倉', 'Equity Tail')} ${fmtCurrencyCompact(currentStage.legacyTailValue, lang)}`
                    : ''}
                </div>
              </div>
            </section>

            {/* 当前阶段运行策略台账（左 1 列策略名 + 右侧上下双分支区分「在途现值 / 当期已落袋」及淡色加总） */}
            <section className="kh-card p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="kh-section-title">
                    {t('productListTitle')}
                    {tr(lang, '（当前运行阶段）', '（當前運行階段）', ' (Current Operating Stage)')}
                  </h3>
                  <p className="kh-section-sub">
                    {tr(
                      lang,
                      '在途本金估值与当期已落袋利润分列呈现，底部淡色标注当期及全周期加总，点击任意策略进入深度详情',
                      '在途本金估值與當期已落袋利潤分列呈現，底部淡色標註當期及全週期加總，點擊任意策略進入深度詳情',
                      'Active account equity and realized stage profits are shown separately with muted stage & full-cycle subtotals; click any row for details.'
                    )}
                  </p>
                </div>
                <span className="num text-xs text-[var(--text-tertiary)]">
                  {tr(
                    lang,
                    `${runningProductStats.length} 只主力策略运行中`,
                    `${runningProductStats.length} 隻主力策略運行中`,
                    `${runningProductStats.length} active core strategies`
                  )}
                </span>
              </div>

              <div className="kh-squircle overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
                {/* 桌面端列头 */}
                <div className="hidden lg:grid lg:grid-cols-[minmax(190px,225px)_1fr] border-b border-[var(--border)] bg-[var(--surface-2)] text-[0.7rem] font-semibold text-[var(--text-tertiary)]">
                  <div className="px-4 py-2.5 border-r border-[var(--border-subtle)]">
                    {tr(lang, '策略 / 当前阶段', '策略 / 當前階段', 'Strategy / Current Phase')}
                  </div>
                  <div className="grid grid-cols-[minmax(96px,0.85fr)_1fr_1fr_1.1fr_1fr] items-center gap-3 pl-6 pr-4 py-2.5">
                    <span>{tr(lang, '分支口径', '分支口徑', 'Branch')}</span>
                    <span className="text-right">
                      {tr(lang, '当期投入本金 / 明细', '當期投入本金 / 明細', 'Stage Capital / Details')}
                    </span>
                    <span className="text-right">
                      {tr(lang, '当前最新估值 / 已落袋', '當前最新估值 / 已落袋', 'Latest Value / Realized')}
                    </span>
                    <span className="text-right">
                      {tr(lang, '变动 / 净值收益', '變動 / 淨值收益', 'Change / NAV Return')}
                    </span>
                    <span className="text-right">
                      {tr(lang, `当期${t('maxDrawdown')}`, `當期${t('maxDrawdown')}`, `Stage ${t('maxDrawdown')}`)}
                    </span>
                  </div>
                </div>

                <div className="divide-y divide-[var(--border)]">
                  {runningProductStats.map(({ product, analytics }) => {
                    const st = statusMeta(analytics.status);
                    const stage = stageItemMap.get(product.id);
                    const bd = stageBreakdownMap.get(product.id);
                    const invested = stage?.invested ?? analytics.currentPhaseInvested;
                    const retained = bd?.currentRetained ?? stage?.retainedProfit ?? 0;
                    const directDiff = analytics.latestValue - invested;
                    const directRet = invested > 0 ? directDiff / invested : 0;
                    const combinedVal = analytics.latestValue + retained;
                    const combinedPnl = directDiff + retained;
                    const combinedRet = invested > 0 ? combinedPnl / invested : 0;
                    const hasDualBranch = retained > 0 && Boolean(bd);

                    return (
                      <div
                        key={product.id}
                        onClick={() => onInspectProduct?.(product.id)}
                        className={`grid grid-cols-1 lg:grid-cols-[minmax(190px,225px)_1fr] transition-colors ${
                          onInspectProduct ? 'cursor-pointer group hover:bg-[var(--surface-hover)]/45' : ''
                        }`}
                      >
                        {/* 左列：策略标识 + 状态 + 当前阶段 */}
                        <div className="flex flex-col justify-center gap-1 px-4 py-3.5 lg:border-r lg:border-[var(--border-subtle)] bg-[var(--surface-2)]/35 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[0.86rem] text-[var(--text-primary)] group-hover:text-[var(--brand)] transition-colors">
                              {localizePlatformName(product.platform, lang)} ·{' '}
                              {localizeProductName(product.name, lang)}
                            </span>
                            {onInspectProduct && (
                              <ArrowUpRight
                                size={14}
                                className="shrink-0 text-[var(--text-tertiary)] group-hover:text-[var(--brand)] transition-colors"
                              />
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="kh-status-dot" style={{ color: st.color }}>
                              {st.label}
                            </span>
                          </div>
                          <div className="text-[0.72rem] leading-snug text-[var(--text-tertiary)]">
                            {analytics.currentPhase
                              ? phaseLabel(analytics.currentPhase)
                              : localizePlatformName(product.platform, lang)}
                          </div>
                        </div>

                        {/* 右列：上下双分支（账户在途 + 当期已落袋）与淡色小字加总 */}
                        <div className="flex flex-col justify-center">
                          {hasDualBranch && bd ? (
                            <>
                              <div className="kh-branch-list">
                                {/* 上分支：在途本金与估值 */}
                                <div className="kh-branch-item">
                                  <div className="grid grid-cols-2 lg:grid-cols-[minmax(96px,0.85fr)_1fr_1fr_1.1fr_1fr] items-center gap-x-3 gap-y-2 py-3 pr-4">
                                    <div className="col-span-2 lg:col-span-1 flex items-center gap-1.5 min-w-0">
                                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)] shrink-0" />
                                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                                        {tr(lang, '账户在途', '帳戶在途', 'Active')}
                                      </span>
                                    </div>
                                    <div className="num text-left lg:text-right min-w-0">
                                      <div className="text-[0.64rem] text-[var(--text-tertiary)] lg:hidden">
                                        {tr(lang, '当期投入本金', '當期投入本金', 'Stage Capital')}
                                      </div>
                                      <div className="text-[0.84rem] font-semibold text-[var(--text-primary)]">
                                        {fmtCurrency(invested)}
                                      </div>
                                      {analytics.currentPhase?.managerMargin ? (
                                        <div className="text-[0.66rem] text-[var(--text-tertiary)]">
                                          {tr(lang, '另含操盘手保证金', '另含操盤手保證金', '+ Trader Margin')}{' '}
                                          {fmtCurrencyCompact(
                                            analytics.currentPhase.managerMargin,
                                            lang
                                          )}
                                        </div>
                                      ) : null}
                                    </div>
                                    <div className="num text-right min-w-0">
                                      <div className="text-[0.64rem] text-[var(--text-tertiary)] lg:hidden">
                                        {tr(lang, '当前最新估值', '當前最新估值', 'Latest Value')}
                                      </div>
                                      <div className="text-[0.86rem] font-bold text-[var(--text-primary)]">
                                        {fmtCurrency(analytics.latestValue)}
                                      </div>
                                      <div className="text-[0.66rem] text-[var(--text-tertiary)]">
                                        {tr(lang, '账户现值', '帳戶現值', 'Live Equity')}
                                      </div>
                                    </div>
                                    <div className="num text-left lg:text-right min-w-0">
                                      <div className="text-[0.64rem] text-[var(--text-tertiary)] lg:hidden">
                                        {tr(lang, '变动 / 净值收益', '變動 / 淨值收益', 'Change / NAV')}
                                      </div>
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
                                        {tr(lang, '净值', '淨值', 'NAV')}{' '}
                                        {fmtNav(analytics.currentPhaseUnitNav)} (
                                        {fmtSignedPct(analytics.currentPhaseReturn)})
                                      </div>
                                    </div>
                                    <div className="num text-right min-w-0">
                                      <div className="text-[0.64rem] text-[var(--text-tertiary)] lg:hidden">
                                        {tr(lang, `当期${t('maxDrawdown')}`, `當期${t('maxDrawdown')}`, `Stage ${t('maxDrawdown')}`)}
                                      </div>
                                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                                        -{fmtPct(analytics.currentPhaseMaxDrawdown)}
                                      </div>
                                      <div className="text-[0.66rem] text-[var(--text-tertiary)]">
                                        {t('currentPhaseTag')}
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {/* 下分支：当期已落袋利润 */}
                                <div className="kh-branch-item border-t border-dashed border-[var(--border-subtle)]">
                                  <div className="grid grid-cols-2 lg:grid-cols-[minmax(96px,0.85fr)_1fr_1fr_1.1fr_1fr] items-center gap-x-3 gap-y-2 py-2.5 pr-4">
                                    <div className="col-span-2 lg:col-span-1 flex items-center gap-1.5 min-w-0">
                                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--up)] shrink-0" />
                                      <span className="text-xs font-semibold text-[var(--up)]">
                                        {tr(lang, '当期已落袋', '當期已落袋', 'Realized')}
                                      </span>
                                    </div>
                                    <div className="num text-left lg:text-right text-[0.72rem] text-[var(--text-tertiary)] min-w-0">
                                      {tr(lang, '总提取', '總提取', 'Extracted')}{' '}
                                      {fmtCurrencyCompact(bd.currentExtracted, lang)} ·{' '}
                                      {tr(lang, '分成', '分成', 'Split')} -
                                      {fmtCurrencyCompact(bd.currentCommission, lang)}
                                    </div>
                                    <div className="num text-right min-w-0">
                                      <div className="text-[0.86rem] font-bold text-[var(--up)]">
                                        +{fmtCurrency(retained)}
                                      </div>
                                      <div className="text-[0.66rem] text-[var(--text-tertiary)]">
                                        {tr(lang, '我方净留存', '我方淨留存', 'Owner Retained')}
                                      </div>
                                    </div>
                                    <div className="col-span-2 lg:col-span-2 text-left lg:text-right text-[0.68rem] text-[var(--text-tertiary)]">
                                      {tr(
                                        lang,
                                        '阶段三已实现利润（不计入在途账户现值）',
                                        '階段三已實現利潤（不計入在途帳戶現值）',
                                        'Realized stage profit (excl. from live equity)'
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* 淡色小字加总条 */}
                              <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-2)]/55 px-4 py-2 text-[0.7rem] leading-relaxed text-[var(--text-tertiary)] flex flex-col gap-0.5">
                                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                                  <span>
                                    {tr(lang, '当期加总：账户', '當期加總：帳戶', 'Stage Total: Account')}{' '}
                                    {fmtCurrency(analytics.latestValue)} +{' '}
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
                                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 opacity-80">
                                    <span>
                                      {tr(
                                        lang,
                                        `全周期加总（含前序 ${fmtCurrencyCompact(bd.priorPeakPrincipal, lang)} 阶段与中途分红）：账户 ${fmtCurrency(analytics.latestValue)} + 累计净分红 ${fmtCurrency(bd.allCycleRetained)} = `,
                                        `全週期加總（含前序 ${fmtCurrencyCompact(bd.priorPeakPrincipal, lang)} 階段與中途分紅）：帳戶 ${fmtCurrency(analytics.latestValue)} + 累計淨分紅 ${fmtCurrency(bd.allCycleRetained)} = `,
                                        `Full Cycle (incl. prior ${fmtCurrencyCompact(bd.priorPeakPrincipal, lang)} & distributions): Account ${fmtCurrency(analytics.latestValue)} + Realized ${fmtCurrency(bd.allCycleRetained)} = `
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
                            <div className="grid grid-cols-2 lg:grid-cols-[minmax(96px,0.85fr)_1fr_1fr_1.1fr_1fr] items-center gap-x-3 gap-y-2 pl-4 lg:pl-6 pr-4 py-3.5">
                              <div className="col-span-2 lg:col-span-1 flex items-center gap-1.5">
                                <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)] shrink-0" />
                                <span className="text-xs font-semibold text-[var(--text-primary)]">
                                  {tr(lang, '账户在途', '帳戶在途', 'Active')}
                                </span>
                              </div>
                              <div className="num text-left lg:text-right min-w-0">
                                <div className="text-[0.64rem] text-[var(--text-tertiary)] lg:hidden">
                                  {tr(lang, '当期投入', '當期投入', 'Stage Capital')}
                                </div>
                                <div className="text-[0.84rem] font-semibold text-[var(--text-primary)]">
                                  {fmtCurrency(invested)}
                                </div>
                              </div>
                              <div className="num text-right min-w-0">
                                <div className="text-[0.64rem] text-[var(--text-tertiary)] lg:hidden">
                                  {tr(lang, '当前估值', '當前估值', 'Latest Value')}
                                </div>
                                <div className="text-[0.86rem] font-bold text-[var(--text-primary)]">
                                  {fmtCurrency(analytics.latestValue)}
                                </div>
                              </div>
                              <div className="num text-left lg:text-right min-w-0">
                                <div className="text-[0.64rem] text-[var(--text-tertiary)] lg:hidden">
                                  {tr(lang, '变动 / 净值', '變動 / 淨值', 'Change / NAV')}
                                </div>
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
                                  {tr(lang, '净值', '淨值', 'NAV')}{' '}
                                  {fmtNav(analytics.currentPhaseUnitNav)} (
                                  {fmtSignedPct(analytics.currentPhaseReturn)}
                                  {analytics.currentPhaseDrawdownIsNotional ? ` ${t('nominalTag')}` : ''})
                                </div>
                              </div>
                              <div className="num text-right min-w-0">
                                <div className="text-[0.64rem] text-[var(--text-tertiary)] lg:hidden">
                                  {tr(lang, `当期${t('maxDrawdown')}`, `當期${t('maxDrawdown')}`, `Stage ${t('maxDrawdown')}`)}
                                </div>
                                <div className="text-xs font-semibold text-[var(--text-primary)]">
                                  -{fmtPct(analytics.currentPhaseMaxDrawdown)}
                                </div>
                                {analytics.currentPhase && (
                                  <div className="text-[0.66rem] text-[var(--text-tertiary)]">
                                    {analytics.currentPhaseDrawdownIsNotional
                                      ? t('currentPhaseNotionalTag')
                                      : t('currentPhaseTag')}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 当期主力合计底栏 */}
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5 text-xs">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {tr(
                      lang,
                      '当期主力策略合计（股票与历史基金当期投入 ¥0）',
                      '當期主力策略合計（股票與歷史基金當期投入 ¥0）',
                      'Active Core Strategies Total (Equities & Liquidated Funds ¥0)'
                    )}
                  </span>
                  <div className="num flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="text-[var(--text-tertiary)]">
                      {tr(lang, '当期投入', '當期投入', 'Capital')}{' '}
                      <strong className="text-[var(--text-primary)]">
                        {fmtCurrency(currentStage.totalInvested)}
                      </strong>
                    </span>
                    <span className="text-[var(--text-tertiary)]">
                      {tr(lang, '在途估值', '在途估值', 'Active Val.')}{' '}
                      <strong className="text-[var(--text-primary)]">
                        {fmtCurrency(currentStage.totalValuation)}
                      </strong>
                    </span>
                    {currentStage.totalRetainedProfit > 0 && (
                      <span className="font-semibold text-[var(--up)]">
                        {tr(lang, '当期落袋', '當期落袋', 'Realized')} +
                        {fmtCurrency(currentStage.totalRetainedProfit)}
                      </span>
                    )}
                    <span
                      className="font-bold"
                      style={{
                        color: currentStage.totalStagePnl >= 0 ? 'var(--up)' : 'var(--down)',
                      }}
                    >
                      {tr(lang, '当期净盈亏', '當期淨盈虧', 'Stage Net P&L')}{' '}
                      {currentStage.totalStagePnl >= 0 ? '+' : ''}
                      {fmtCurrency(currentStage.totalStagePnl)} (
                      {fmtSignedPct(currentStage.totalStageReturn)})
                    </span>
                  </div>
                </div>
              </div>

              {/* 银行现金备用金留存条（与风险策略明确分列，不计入风险盈亏与回撤） */}
              {cashProductStats.length > 0 && (
                <div className="mt-4 flex flex-col gap-2">
                  {cashProductStats.map(({ product, analytics }) => (
                    <div
                      key={`admin-cash-${product.id}`}
                      onClick={() => onInspectProduct?.(product.id)}
                      className={`kh-squircle flex flex-wrap items-center justify-between gap-3 rounded-[11px] border border-[var(--brand-border)] bg-[var(--brand-soft)]/50 px-4 py-3 text-xs transition-colors ${
                        onInspectProduct ? 'cursor-pointer hover:bg-[var(--brand-soft)]' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                        <span className="h-2 w-2 rounded-full bg-[var(--brand)] shrink-0" />
                        <span className="font-bold text-[var(--text-primary)]">
                          {localizePlatformName(product.platform, lang)} ·{' '}
                          {localizeProductName(product.name, lang)}
                        </span>
                        <span className="kh-squircle rounded-[6px] bg-[var(--surface)] px-2 py-0.5 text-[0.68rem] font-semibold text-[var(--brand)]">
                          {tr(lang, '现金备用 · 非风险仓位', '現金備用 · 非風險倉位', 'Cash Reserve · Non-Risk')}
                        </span>
                        <span className="text-[0.72rem] text-[var(--text-tertiary)]">
                          {tr(
                            lang,
                            '12/28 由中信期货阶段三结清转入（含银期转出 ¥39.89万与 3万保本补款）',
                            '12/28 由中信期貨階段三結清轉入（含銀期轉出 ¥39.89萬與 3萬保本補款）',
                            'Transferred Dec 28 from CITIC Futures Phase 3 settlement (incl. ¥30K guarantee top-up)'
                          )}
                        </span>
                      </div>
                      <div className="num flex items-center gap-3 shrink-0">
                        <span className="text-[0.7rem] text-[var(--text-tertiary)]">
                          {analytics.latestValueDate || '-'}
                        </span>
                        <strong className="text-sm font-extrabold text-[var(--text-primary)]">
                          {fmtCurrency(analytics.latestValue)}
                        </strong>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 各产品净值走势（默认聚焦在当前运行阶段） */}
            {orderedChartStats.length > 0 && (
              <section className="kh-card p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="kh-section-title">{t('productNavTrendTitle')}</h3>
                    <p className="kh-section-sub">{t('navCompareSub')}</p>
                  </div>

                  {orderedChartStats.length > 1 && (
                    <div className="kh-segmented">
                      <button
                        type="button"
                        onClick={() => setChartLayout('focus')}
                        className={`kh-segmented-btn ${chartLayout === 'focus' ? 'is-active' : ''}`}
                      >
                        {lang === 'en' ? 'Focus' : lang === 'zh-hant' ? '聚焦視圖' : '聚焦视图'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setChartLayout('grid')}
                        className={`kh-segmented-btn ${chartLayout === 'grid' ? 'is-active' : ''}`}
                      >
                        {lang === 'en' ? 'Compare All' : lang === 'zh-hant' ? '全部展開' : '全部展开'}
                      </button>
                    </div>
                  )}
                </div>

                {chartLayout === 'focus' && focusedItem ? (
                  <div className="flex flex-col gap-5">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                      {orderedChartStats.map(({ product, analytics }) => {
                        const active = product.id === focusedItem.product.id;
                        const st = statusMeta(analytics.status);
                        return (
                          <button
                            key={product.id}
                            type="button"
                            onClick={() => setFocusedProductId(product.id)}
                            className="kh-squircle flex flex-col gap-1.5 rounded-[11px] border p-3.5 text-left transition-all cursor-pointer"
                            style={{
                              background: active ? 'var(--brand-soft)' : 'var(--surface-2)',
                              borderColor: active ? 'var(--brand-border)' : 'var(--border-subtle)',
                            }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="truncate text-[0.82rem] font-bold"
                                style={{
                                  color: active ? 'var(--brand)' : 'var(--text-primary)',
                                }}
                              >
                                {localizePlatformName(product.platform, lang)} ·{' '}
                                {localizeProductName(product.name, lang)}
                              </span>
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ background: st.color }}
                                title={st.label}
                              />
                            </div>
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="num text-xs font-semibold text-[var(--text-secondary)]">
                                {fmtNav(analytics.currentPhaseUnitNav)}
                              </span>
                              <span
                                className="num text-xs font-bold"
                                style={{
                                  color:
                                    analytics.currentPhaseReturn >= 0
                                      ? 'var(--up)'
                                      : 'var(--down)',
                                }}
                              >
                                {fmtSignedPct(analytics.currentPhaseReturn)}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {(() => {
                      const idx = orderedChartStats.findIndex(
                        (s) => s.product.id === focusedItem.product.id
                      );
                      const { product, analytics } = focusedItem;
                      const { activePhaseId, resolved, chartPts, primaryColor } = buildChartPayload(
                        focusedItem,
                        Math.max(0, idx)
                      );
                      const st = statusMeta(analytics.status);
                      return (
                        <div className="flex flex-col gap-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-tertiary)]">
                              <span className="text-sm font-bold text-[var(--text-primary)]">
                                {localizePlatformName(product.platform, lang)} ·{' '}
                                {localizeProductName(product.name, lang)}
                              </span>
                              <span className="kh-status-dot" style={{ color: st.color }}>
                                {st.label}
                              </span>
                              <span>
                                {analytics.isWindingDown ? t('tailPositionLabel') : t('marketValue')}{' '}
                                <strong className="num text-[var(--text-primary)]">
                                  {fmtCurrency(analytics.latestValue)}
                                </strong>
                              </span>
                              <span className="num">{analytics.latestValueDate || '-'}</span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {product.phases.length > 0 && (
                                <select
                                  className="kh-input h-8 text-xs w-auto max-w-[230px]"
                                  value={activePhaseId}
                                  onChange={(e) =>
                                    setPhaseFilters((prev) => ({
                                      ...prev,
                                      [product.id]: e.target.value,
                                    }))
                                  }
                                >
                                  <option value="all">{t('allPhases')}</option>
                                  {product.phases.map((ph) => (
                                    <option key={ph.id} value={ph.id}>
                                      {phaseLabel(ph)}
                                    </option>
                                  ))}
                                </select>
                              )}
                              {onInspectProduct && (
                                <button
                                  type="button"
                                  onClick={() => onInspectProduct(product.id)}
                                  className="kh-btn kh-btn-ghost kh-btn-sm"
                                >
                                  <span>{t('viewDetail')}</span>
                                  <ArrowUpRight size={13} />
                                </button>
                              )}
                            </div>
                          </div>

                          <PremiumNavChart
                            key={`${product.id}-${activePhaseId}`}
                            points={chartPts}
                            primaryLabel={localizeProductName(product.name, lang)}
                            benchmarkLabel={resolved.label || undefined}
                            benchmarkDetail={resolved.detail}
                            excessLabel={t('excessReturn')}
                            navModeLabel={t('navViewMode')}
                            maxDrawdownLabel={t('maxDrawdown')}
                            theme={theme}
                            lang={lang}
                            primaryColor={primaryColor}
                            height={310}
                            showRangePills
                            showZoom={chartPts.length > 60}
                          />
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                    {orderedChartStats.map((item, idx) => {
                      const { product, analytics } = item;
                      const { activePhaseId, resolved, chartPts, primaryColor } = buildChartPayload(
                        item,
                        idx
                      );
                      const st = statusMeta(analytics.status);
                      return (
                        <div
                          key={product.id}
                          className="kh-subcard flex flex-col gap-3 p-4 sm:p-5 bg-[var(--surface)]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-sm text-[var(--text-primary)]">
                                  {localizePlatformName(product.platform, lang)} ·{' '}
                                  {localizeProductName(product.name, lang)}
                                </span>
                                <span className="kh-status-dot" style={{ color: st.color }}>
                                  {st.label}
                                </span>
                              </div>
                              <div className="num mt-0.5 text-xs text-[var(--text-tertiary)]">
                                {fmtCurrency(analytics.latestValue)} ·{' '}
                                {analytics.latestValueDate || '-'}
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {product.phases.length > 0 && (
                                <select
                                  className="kh-input h-8 text-xs w-auto max-w-[180px]"
                                  value={activePhaseId}
                                  onChange={(e) =>
                                    setPhaseFilters((prev) => ({
                                      ...prev,
                                      [product.id]: e.target.value,
                                    }))
                                  }
                                >
                                  <option value="all">{t('allPhases')}</option>
                                  {product.phases.map((ph) => (
                                    <option key={ph.id} value={ph.id}>
                                      {phaseLabel(ph)}
                                    </option>
                                  ))}
                                </select>
                              )}
                              {onInspectProduct && (
                                <button
                                  type="button"
                                  onClick={() => onInspectProduct(product.id)}
                                  className="kh-btn kh-btn-ghost kh-btn-sm"
                                >
                                  <ArrowUpRight size={13} />
                                </button>
                              )}
                            </div>
                          </div>

                          <PremiumNavChart
                            key={`${product.id}-${activePhaseId}`}
                            points={chartPts}
                            primaryLabel={localizeProductName(product.name, lang)}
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
          </div>

          {/* ═══════════════════════════════════════════════════════
              第二层：历史与全周期累计总账（过往投资、已退出策略、保本负债）
             ═══════════════════════════════════════════════════════ */}
          <div className="mt-2 border-t border-[var(--border-strong)] pt-7 flex flex-col gap-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="h-2 w-2 rounded-full bg-[var(--text-tertiary)]" />
                <h2 className="text-[0.95rem] font-bold tracking-tight text-[var(--text-primary)]">
                  {lang === 'en'
                    ? 'Cumulative & Historical Ledger'
                    : lang === 'zh-hant'
                      ? '歷史與全週期累計總帳'
                      : '历史与全周期累计总账'}
                </h2>
              </div>
              <span className="text-xs text-[var(--text-tertiary)]">
                {tr(
                  lang,
                  '完整保留历史初始投入、已清盘基金、近乎封盘股票以及跨阶段累计分润与保本兑付结构，与当期运行分开核算',
                  '完整保留歷史初始投入、已清盤基金、近乎封盤股票以及跨階段累計分潤與保本兌付結構，與當期運行分開核算',
                  'Preserves original capital, liquidated funds, residual equities, cumulative profit splits, and principal-protected obligations separately from current operations.'
                )}
              </span>
            </div>

            {/* 全周期累计 4 栏总账条（次级浅底与当期明确区隔） */}
            <section className="kh-kpi-strip grid grid-cols-1 divide-y divide-[var(--border-subtle)] bg-[var(--surface-2)] sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
              <div className="p-5 sm:border-b sm:border-r xl:border-b-0 xl:border-r-0 border-[var(--border-subtle)]">
                <div className="kh-label">
                  {tr(lang, '初始出资总盘（全周期）', '初始出資總盤（全週期）', 'Initial Total Pool (Full Cycle)')}
                </div>
                <div className="num mt-2 text-2xl font-extrabold text-[var(--text-primary)] leading-none">
                  {fmtCurrencyCompact(summary.totalContributorPrincipal, lang)}
                </div>
                <div className="num mt-2 text-[0.72rem] text-[var(--text-tertiary)]">
                  {tr(lang, '保本', '保本', 'Protected')}{' '}
                  {fmtCurrencyCompact(summary.protectedPrincipalTotal, lang)} +{' '}
                  {tr(lang, '自有', '自有', 'Own')}{' '}
                  {fmtCurrencyCompact(summary.managerOwnPrincipal, lang)}
                </div>
              </div>

              <div className="p-5 sm:border-b xl:border-b-0 border-[var(--border-subtle)]">
                <div className="kh-label">
                  {tr(lang, '全周期跨阶段累计盈亏', '全週期跨階段累計盈虧', 'Full-Cycle Cumulative P&L')}
                </div>
                <div
                  className="num mt-2 text-2xl font-extrabold leading-none"
                  style={{
                    color: summary.totalCombinedPnl >= 0 ? 'var(--up)' : 'var(--down)',
                  }}
                >
                  {summary.totalCombinedPnl >= 0 ? '+' : ''}
                  {fmtCurrencyCompact(summary.totalCombinedPnl, lang)}
                </div>
                <div className="num mt-2 text-[0.72rem] text-[var(--text-tertiary)]">
                  {tr(lang, '跨阶段净投入', '跨階段淨投入', 'All-Stage Net')}{' '}
                  {fmtCurrencyCompact(summary.totalRiskInvested, lang)} ·{' '}
                  {tr(lang, '已清盘实现', '已清盤實現', 'Closed Realized')}{' '}
                  {fmtCurrencyCompact(summary.closedRealizedPnl, lang)}
                </div>
              </div>

              <div className="p-5 sm:border-r xl:border-r-0 border-[var(--border-subtle)]">
                <div className="kh-label">
                  {tr(lang, '全周期累计提取净留存', '全週期累計提取淨留存', 'Cumulative Retained Profit')}
                </div>
                <div className="num mt-2 text-2xl font-extrabold text-[var(--up)] leading-none">
                  +{fmtCurrencyCompact(summary.totalExtractedProfit - summary.totalCommissionPaid, lang)}
                </div>
                <div className="num mt-2 text-[0.72rem] text-[var(--text-tertiary)]">
                  {tr(lang, '总提取', '總提取', 'Extracted')}{' '}
                  {fmtCurrencyCompact(summary.totalExtractedProfit, lang)} ·{' '}
                  {tr(lang, '分成', '分成', 'Fees')} -
                  {fmtCurrencyCompact(summary.totalCommissionPaid, lang)}
                </div>
              </div>

              <div className="p-5">
                <div className="kh-label">{t('protectedLiabilityTotal')}</div>
                <div className="num mt-2 text-2xl font-extrabold text-[var(--text-primary)] leading-none">
                  {fmtCurrencyCompact(summary.totalProtectedLiability, lang)}
                </div>
                <div className="num mt-2 text-[0.72rem] text-[var(--text-tertiary)]">
                  {tr(lang, '已付利息', '已付利息', 'Paid Int.')}{' '}
                  {fmtCurrencyCompact(summary.totalInterestPaid, lang)} ·{' '}
                  {tr(lang, '待结', '待結', 'Unpaid')}{' '}
                  {fmtCurrencyExact(summary.totalUnpaidFixedInterest)}
                </div>
              </div>
            </section>

            {/* 历史已清盘 / 近乎封盘策略归档表（招商银行基金 + 东方财富股票） */}
            {archivedProductStats.length > 0 && (
              <section className="kh-card p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="kh-section-title">{t('closedArchiveTitle')}</h3>
                    <p className="kh-section-sub">{t('closedArchiveSub')}</p>
                  </div>
                  <span className="num text-xs text-[var(--text-tertiary)]">
                    {tr(lang, '当期新增投入均为 ¥0', '當期新增投入均為 ¥0', 'Current Stage New Capital ¥0')}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="kh-table">
                    <thead>
                      <tr>
                        <th>{t('productName')}</th>
                        <th>{t('status')}</th>
                        <th>{t('closedDateLabel')}</th>
                        <th className="text-right">{tr(lang, '历史原投入', '歷史原投入', 'Orig. Capital')}</th>
                        <th className="text-right">{t('transferredOutLabel')}</th>
                        <th className="text-right">{t('tailPositionLabel')}</th>
                        <th className="text-right">{tr(lang, '历史累计盈亏', '歷史累計盈虧', 'Historical P&L')}</th>
                        <th>{t('rotationRedirectedTo')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {archivedProductStats.map(({ product, analytics }) => {
                        const st = statusMeta(analytics.status);
                        const targetProd = product.transition?.targetProductId
                          ? data.products.find(
                              (p) => p.id === product.transition?.targetProductId
                            )
                          : null;
                        const transferredAmt =
                          product.transition?.amount ?? analytics.totalWithdrawals;
                        return (
                          <tr
                            key={product.id}
                            onClick={() => onInspectProduct?.(product.id)}
                            className={onInspectProduct ? 'cursor-pointer group' : undefined}
                          >
                            <td>
                              <div className="font-semibold text-[var(--text-secondary)] group-hover:text-[var(--brand)] transition-colors">
                                {localizeProductName(product.name, lang)}
                              </div>
                              <div className="text-xs text-[var(--text-tertiary)]">
                                {localizePlatformName(product.platform, lang)} ·{' '}
                                {tr(lang, '当期投入 ¥0', '當期投入 ¥0', 'Stage Cap ¥0')}
                              </div>
                            </td>
                            <td>
                              <span className="kh-status-dot" style={{ color: st.color }}>
                                {st.label}
                              </span>
                            </td>
                            <td className="num text-xs text-[var(--text-secondary)]">
                              {product.closedAt || analytics.latestValueDate || '-'}
                            </td>
                            <td className="num text-right text-[var(--text-secondary)]">
                              {fmtCurrency(analytics.basePrincipal)}
                            </td>
                            <td className="num text-right font-semibold text-[var(--brand)]">
                              {fmtCurrency(transferredAmt)}
                            </td>
                            <td className="num text-right text-[var(--text-primary)]">
                              <div>{fmtCurrency(analytics.latestValue)}</div>
                              {analytics.isWindingDown && product.transition && (
                                <div className="text-[0.68rem] text-[var(--text-tertiary)]">
                                  {t('valueInclTransferred')}{' '}
                                  {fmtCurrencyCompact(analytics.totalValueWithTransferred, lang)}
                                </div>
                              )}
                            </td>
                            <td
                              className="num text-right font-semibold"
                              style={{
                                color: analytics.totalPnl >= 0 ? 'var(--up)' : 'var(--down)',
                              }}
                            >
                              <div>
                                {analytics.totalPnl >= 0 ? '+' : ''}
                                {fmtCurrency(analytics.totalPnl)} ({fmtSignedPct(analytics.simpleReturn)})
                              </div>
                              {(stageBreakdownMap.get(product.id)?.allCycleRetained ?? 0) > 0 && (
                                <div className="text-[0.68rem] font-medium text-[var(--up)]">
                                  {tr(lang, '另已落袋净分红', '另已落袋淨分紅', '+ Net Realized')} +
                                  {fmtCurrencyCompact(
                                    stageBreakdownMap.get(product.id)!.allCycleRetained,
                                    lang
                                  )}
                                </div>
                              )}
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

                {/* 前序阶段结转与中途分红归档（如中信期货 150万 -> 43万，完整呈现账面回撤与中途净分红） */}
                {priorPhaseItems.length > 0 && (
                  <div className="mt-4 flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--text-secondary)]">
                        {tr(
                          lang,
                          '前序阶段结转与中途已落袋分红',
                          '前序階段結轉與中途已落袋分紅',
                          'Prior Phase Rollover & Interim Distributions'
                        )}
                      </span>
                      <span className="text-[0.7rem] text-[var(--text-tertiary)]">
                        {tr(
                          lang,
                          '完整记录前序阶段的本金回撤与中途净分红，避免仅看账面跌幅遗漏已实现收益',
                          '完整紀錄前序階段的本金回撤與中途淨分紅，避免僅看帳面跌幅遺漏已實現收益',
                          'Captures both prior principal drawdown and interim realized distributions so realized profits are never overlooked.'
                        )}
                      </span>
                    </div>
                    {priorPhaseItems.map(({ product, bd }) => (
                      <div
                        key={`admin-prior-${product.id}`}
                        onClick={() => onInspectProduct?.(product.id)}
                        className={`kh-squircle overflow-hidden rounded-[11px] border border-[var(--border)] bg-[var(--surface-2)]/30 transition-colors ${
                          onInspectProduct ? 'cursor-pointer group hover:bg-[var(--surface-hover)]/45' : ''
                        }`}
                      >
                        <div className="grid grid-cols-1 lg:grid-cols-[minmax(190px,225px)_1fr]">
                          <div className="flex flex-col justify-center gap-1 px-4 py-3 lg:border-r lg:border-[var(--border-subtle)] bg-[var(--surface-2)]/45 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[0.84rem] text-[var(--text-secondary)] group-hover:text-[var(--brand)] transition-colors">
                                {localizePlatformName(product.platform, lang)} ·{' '}
                                {localizeProductName(product.name, lang)}
                              </span>
                              {onInspectProduct && (
                                <ArrowUpRight
                                  size={13}
                                  className="shrink-0 text-[var(--text-tertiary)] group-hover:text-[var(--brand)]"
                                />
                              )}
                            </div>
                            <span className="kh-status-dot text-[var(--text-tertiary)]">
                              {tr(lang, '前序已结转至当前阶段', '前序已結轉至當前階段', 'Rolled into Current Stage')}
                            </span>
                            <div className="text-[0.7rem] text-[var(--text-tertiary)]">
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
                              <div className="kh-branch-item">
                                <div className="grid grid-cols-2 lg:grid-cols-[minmax(96px,0.85fr)_1fr_1fr_1.1fr_1fr] items-center gap-x-3 gap-y-2 py-2.5 pr-4">
                                  <div className="col-span-2 lg:col-span-1 flex items-center gap-1.5">
                                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--text-tertiary)] shrink-0" />
                                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                                      {tr(lang, '本金结转', '本金結轉', 'Rollover')}
                                    </span>
                                  </div>
                                  <div className="num text-left lg:text-right min-w-0">
                                    <div className="text-[0.82rem] text-[var(--text-secondary)]">
                                      {fmtCurrency(bd.priorPeakPrincipal)}
                                    </div>
                                    <div className="text-[0.65rem] text-[var(--text-tertiary)]">
                                      {tr(lang, '历史原投入', '歷史原投入', 'Orig. Capital')}
                                    </div>
                                  </div>
                                  <div className="num text-right min-w-0">
                                    <div className="text-[0.82rem] font-semibold text-[var(--text-primary)]">
                                      {fmtCurrency(bd.priorAccountEndValue)}
                                    </div>
                                    <div className="text-[0.65rem] text-[var(--text-tertiary)]">
                                      {tr(lang, '结转至阶段三', '結轉至階段三', 'Rolled to Phase 3')}
                                    </div>
                                  </div>
                                  <div className="num col-span-2 lg:col-span-2 text-left lg:text-right min-w-0">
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

                              <div className="kh-branch-item border-t border-dashed border-[var(--border-subtle)]">
                                <div className="grid grid-cols-2 lg:grid-cols-[minmax(96px,0.85fr)_1fr_1fr_1.1fr_1fr] items-center gap-x-3 gap-y-2 py-2.5 pr-4">
                                  <div className="col-span-2 lg:col-span-1 flex items-center gap-1.5">
                                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--up)] shrink-0" />
                                    <span className="text-xs font-semibold text-[var(--up)]">
                                      {tr(lang, '中途分红', '中途分紅', 'Interim Dist.')}
                                    </span>
                                  </div>
                                  <div className="num text-left lg:text-right text-[0.72rem] text-[var(--text-tertiary)] min-w-0">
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
                                  <div className="num col-span-2 lg:col-span-2 text-left lg:text-right text-[0.68rem] text-[var(--text-tertiary)] min-w-0">
                                    {tr(lang, '总提取', '總提取', 'Extracted')}{' '}
                                    {fmtCurrency(bd.priorExtracted)} ·{' '}
                                    {tr(lang, '管理人分成', '管理人分成', 'Manager Fees')} -
                                    {fmtCurrency(bd.priorCommission)}
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-2)]/55 px-4 py-2 text-[0.7rem] text-[var(--text-tertiary)] flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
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
                                    color:
                                      bd.priorNetPnlWithDiv >= 0 ? 'var(--up)' : 'var(--down)',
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
            )}

            {/* 策略换仓与资金流转脉络 */}
            <StrategyTransitionFlow
              products={data.products}
              profitRecords={data.profitRecords}
              lang={lang}
              t={t}
            />

            {/* 资产配置分布 + 资金来源与保本兑付结构 */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[0.78fr_1.42fr] items-stretch">
              <section className="kh-card p-5 sm:p-6 flex flex-col justify-between">
                <div>
                  <h3 className="kh-section-title">{t('allocationChartTitle')}</h3>
                  <p className="kh-section-sub">{t('allocationChartSub')}</p>
                </div>

                <div className="my-2">
                  <EChartBox option={pieOption} height={190} />
                </div>

                <div className="flex flex-col divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-2">
                  {pieSlices.map((s) => (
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
              </section>

              {summary.investorLiabilities.length > 0 && (
                <section className="kh-card p-5 sm:p-6 flex flex-col justify-between">
                  <div>
                    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <ShieldCheck size={15} className="text-[var(--up)] shrink-0" />
                          <h3 className="kh-section-title">{t('capitalStructureTitle')}</h3>
                        </div>
                        <p className="kh-section-sub">{t('capitalStructureSub')}</p>
                      </div>
                    </div>

                    <div className="mb-4 grid grid-cols-1 divide-y divide-[var(--border-subtle)] rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] sm:grid-cols-3 sm:divide-y-0 sm:divide-x kh-squircle">
                      <div className="px-3.5 py-2.5 min-w-0">
                        <div className="text-[0.68rem] text-[var(--text-tertiary)] leading-snug">
                          {t('protectedPrincipal')}
                        </div>
                        <div className="num mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                          {fmtCurrencyCompact(summary.protectedPrincipalTotal, lang)}
                        </div>
                      </div>
                      <div className="px-3.5 py-2.5 min-w-0">
                        <div className="text-[0.68rem] text-[var(--text-tertiary)] leading-snug">
                          {t('managerOwnCapital')}
                        </div>
                        <div className="num mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                          {fmtCurrencyCompact(summary.managerOwnPrincipal, lang)}
                        </div>
                      </div>
                      <div className="px-3.5 py-2.5 min-w-0">
                        <div className="text-[0.68rem] text-[var(--text-tertiary)] leading-snug">
                          {t('unpaidInterest')}
                        </div>
                        <div className="num mt-0.5 text-sm font-bold text-[var(--orange-500)]">
                          {fmtCurrencyExact(summary.totalUnpaidFixedInterest)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="kh-table">
                      <thead>
                        <tr>
                          <th>{t('investorListTitle')}</th>
                          <th>{t('type')}</th>
                          <th className="text-right">{t('protectedPrincipal')}</th>
                          <th className="text-right">{t('fixedRate')}</th>
                          <th className="text-right">{t('accruedInterest')}</th>
                          <th className="text-right">{t('paidInterest')}</th>
                          <th className="text-right">{t('unpaidInterest')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {summary.investorLiabilities.map((row) => (
                          <tr key={row.investorId}>
                            <td className="font-semibold">
                              {localizeInvestorName(row.name, lang)}{' '}
                              <span className="num text-xs font-normal text-[var(--text-tertiary)]">
                                #{row.investorId}
                              </span>
                            </td>
                            <td>
                              <span
                                className="kh-status-dot"
                                style={{
                                  color:
                                    row.role === 'fixed_protected' ? 'var(--up)' : 'var(--brand)',
                                }}
                              >
                                {row.role === 'fixed_protected'
                                  ? t('investorRoleProtected')
                                  : t('investorRoleSelf')}
                              </span>
                            </td>
                            <td className="num text-right font-semibold">
                              {fmtCurrency(row.netPrincipal)}
                            </td>
                            <td className="num text-right font-medium text-[var(--brand)]">
                              {row.fixedRate != null ? `${(row.fixedRate * 100).toFixed(2)}%` : '-'}
                            </td>
                            <td className="num text-right text-[var(--text-secondary)]">
                              {row.fixedRate != null ? fmtCurrencyExact(row.accruedInterest) : '-'}
                            </td>
                            <td className="num text-right text-[var(--up)]">
                              {row.fixedRate != null ? fmtCurrencyExact(row.paidInterest) : '-'}
                            </td>
                            <td
                              className="num text-right font-semibold"
                              style={{
                                color:
                                  row.fixedRate == null
                                    ? 'var(--text-tertiary)'
                                    : row.unpaidInterest > 0
                                      ? 'var(--orange-500)'
                                      : 'var(--up)',
                              }}
                            >
                              {row.fixedRate != null
                                ? row.unpaidInterest < 0
                                  ? `${tr(lang, '预付', '預付', 'Prepaid')} ${fmtCurrencyExact(Math.abs(row.unpaidInterest))}`
                                  : fmtCurrencyExact(row.unpaidInterest)
                                : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>
          </div>
        </>
      ) : (
        /* 历史利润瀑布 */
        <>
          <section className="kh-kpi-strip grid grid-cols-1 divide-y divide-[var(--border-subtle)] lg:grid-cols-[1.25fr_2fr] lg:divide-y-0 lg:divide-x">
            <div className="p-6 flex flex-col justify-center">
              <div className="kh-label">{t('retainedSurplus')}</div>
              <div
                className="num mt-2 text-3xl font-extrabold tracking-tight"
                style={{ color: summary.retainedSurplus >= 0 ? 'var(--up)' : 'var(--down)' }}
              >
                {summary.retainedSurplus >= 0 ? '+' : ''}
                {fmtCurrency(summary.retainedSurplus)}
              </div>
              <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-3)]">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(0, Math.min(100, summary.retentionRate * 100))}%`,
                    background: 'var(--up)',
                  }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-tertiary)]">
                <span>{t('retentionRate')}</span>
                <strong className="num text-[var(--text-primary)]">
                  {fmtPct(summary.retentionRate)}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-y divide-[var(--border-subtle)] sm:grid-cols-4 sm:divide-y-0">
              <div className="p-5 flex flex-col justify-between">
                <div className="kh-label">{t('extractedProfit')}</div>
                <div>
                  <div className="num mt-3 text-xl font-extrabold text-[var(--up)]">
                    +{fmtCurrencyCompact(summary.totalExtractedProfit, lang)}
                  </div>
                  <div className="num mt-1 text-xs text-[var(--text-tertiary)]">
                    {data.profitRecords.length} {tr(lang, '笔', '筆', 'entries')}
                  </div>
                </div>
              </div>
              <div className="p-5 flex flex-col justify-between">
                <div className="kh-label">{t('commissionPaid')}</div>
                <div>
                  <div className="num mt-3 text-xl font-extrabold text-[var(--orange-500)]">
                    -{fmtCurrencyCompact(summary.totalCommissionPaid, lang)}
                  </div>
                  <div className="num mt-1 text-xs text-[var(--text-tertiary)]">
                    {data.commissionRecords.length} {tr(lang, '笔', '筆', 'entries')}
                  </div>
                </div>
              </div>
              <div className="p-5 flex flex-col justify-between">
                <div className="kh-label">{t('interestPaid')}</div>
                <div>
                  <div className="num mt-3 text-xl font-extrabold text-[var(--brand)]">
                    -{fmtCurrencyCompact(summary.totalInterestPaid, lang)}
                  </div>
                  <div className="num mt-1 text-xs text-[var(--text-tertiary)]">
                    {countedInterestCount} {tr(lang, '笔', '筆', 'entries')}
                    {excludedInterestCount > 0
                      ? tr(
                          lang,
                          ` · 另 ${excludedInterestCount} 笔不计息`,
                          ` · 另 ${excludedInterestCount} 筆不計息`,
                          ` · +${excludedInterestCount} excl.`
                        )
                      : ''}
                  </div>
                </div>
              </div>
              <div className="p-5 flex flex-col justify-between">
                <div className="kh-label">{t('closedRealizedSummary')}</div>
                <div>
                  <div
                    className="num mt-3 text-xl font-extrabold"
                    style={{ color: summary.closedRealizedPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
                  >
                    {summary.closedRealizedPnl >= 0 ? '+' : ''}
                    {fmtCurrencyCompact(summary.closedRealizedPnl, lang)}
                  </div>
                  <div className="num mt-1 text-xs text-[var(--text-tertiary)]">
                    {tr(
                      lang,
                      `${summary.closedProductCount} 只已清盘策略`,
                      `${summary.closedProductCount} 隻已清盤策略`,
                      `${summary.closedProductCount} liquidated`
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 三栏流水明细 */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            <section className="kh-card p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  {t('extractedProfit')}
                </h3>
                <span className="num text-xs text-[var(--text-tertiary)]">
                  {data.profitRecords.length} {tr(lang, '笔', '筆', 'entries')}
                </span>
              </div>
              <div className="max-h-[320px] overflow-auto">
                <table className="kh-table">
                  <thead>
                    <tr>
                      <th>{t('date')}</th>
                      <th>{t('productName')}</th>
                      <th className="text-right">{t('amount')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...data.profitRecords]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((r) => (
                        <tr key={r.id}>
                          <td className="num text-xs text-[var(--text-secondary)]">{r.date}</td>
                          <td className="text-xs font-medium">
                            {(() => {
                              const pr = data.products.find((p) => p.id === r.productId);
                              return pr ? localizeProductName(pr.name, lang) : r.productId;
                            })()}
                          </td>
                          <td className="num text-right text-xs font-semibold text-[var(--up)]">
                            +{fmtCurrency(r.amount)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="kh-card p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  {t('commissionPaid')}
                </h3>
                <span className="num text-xs text-[var(--text-tertiary)]">
                  {data.commissionRecords.length} {tr(lang, '笔', '筆', 'entries')}
                </span>
              </div>
              <div className="max-h-[320px] overflow-auto">
                <table className="kh-table">
                  <thead>
                    <tr>
                      <th>{t('date')}</th>
                      <th>{t('managerLabel')}</th>
                      <th className="text-right">{t('amount')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...data.commissionRecords]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((r) => (
                        <tr key={r.id}>
                          <td className="num text-xs text-[var(--text-secondary)]">{r.date}</td>
                          <td className="text-xs font-medium">
                            {localizeManagerName(r.managerName, lang)}
                          </td>
                          <td className="num text-right text-xs font-semibold text-[var(--orange-500)]">
                            -{fmtCurrency(r.amount)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="kh-card p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  {t('interestPaid')}
                </h3>
                <span className="num text-xs text-[var(--text-tertiary)]">
                  {countedInterestCount} {tr(lang, '笔', '筆', 'entries')}
                  {excludedInterestCount > 0
                    ? tr(
                        lang,
                        ` · ${excludedInterestCount} 笔不计息`,
                        ` · ${excludedInterestCount} 筆不計息`,
                        ` · ${excludedInterestCount} excl.`
                      )
                    : ''}
                </span>
              </div>
              <div className="max-h-[320px] overflow-auto">
                <table className="kh-table">
                  <thead>
                    <tr>
                      <th>{t('date')}</th>
                      <th>{t('investorIdLabel')}</th>
                      <th className="text-right">{t('amount')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...data.interestRecords]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((r) => {
                        const isExcluded = !isCountedInterestRecord(r);
                        return (
                          <tr
                            key={r.id}
                            className={isExcluded ? 'opacity-75' : undefined}
                            title={r.note ? localizeCommonNote(r.note, lang) : undefined}
                          >
                            <td className="num text-xs text-[var(--text-secondary)]">{r.date}</td>
                            <td className="text-xs font-medium">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span>
                                  {(() => {
                                    const inv = data.investors.find((i) => i.id === r.investorId);
                                    return inv ? localizeInvestorName(inv.name, lang) : r.investorId;
                                  })()}
                                </span>
                                {isExcluded && (
                                  <span className="inline-flex items-center rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface-3)] px-1.5 py-0.5 text-[0.62rem] font-semibold text-[var(--text-secondary)] kh-squircle">
                                    {tr(lang, '代持 · 不计息', '代持 · 不計息', 'Excl.')}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td
                              className={`num text-right text-xs font-semibold ${
                                isExcluded ? 'text-[var(--text-tertiary)]' : 'text-[var(--brand)]'
                              }`}
                            >
                              {isExcluded ? fmtCurrency(r.amount) : `-${fmtCurrency(r.amount)}`}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}

      {showWeeklyReport && (
        <ReportPreviewModal
          mode="weekly"
          data={data}
          lang={lang}
          onClose={() => setShowWeeklyReport(false)}
        />
      )}
    </div>
  );
}
