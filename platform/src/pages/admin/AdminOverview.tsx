import { useMemo, useState } from 'react';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import type { EChartsCoreOption } from 'echarts/core';
import { EChartBox, getChartPalette } from '../../components/EChartBox';
import { PremiumNavChart, type NavChartPoint } from '../../components/PremiumNavChart';
import { StrategyTransitionFlow } from '../../components/StrategyTransitionFlow';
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
import type { PlatformDataV2, ProductStatus } from '../../core/schema';
import type { I18nKey, Lang } from '../../i18n/dict';

interface AdminOverviewProps {
  data: PlatformDataV2;
  theme: 'light' | 'dark';
  lang: Lang;
  t: (key: I18nKey, params?: Record<string, string | number>) => string;
  onInspectProduct?: (productId: string) => void;
}

export function AdminOverview({
  data,
  theme,
  lang,
  t,
  onInspectProduct,
}: AdminOverviewProps) {
  const [subTab, setSubTab] = useState<'assets' | 'profit'>('assets');
  const [chartLayout, setChartLayout] = useState<'focus' | 'grid'>('focus');
  const [phaseFilters, setPhaseFilters] = useState<Record<string, string>>({});

  const summary = useMemo(() => computePlatformSummary(data), [data]);
  const riskProducts = useMemo(
    () =>
      visibleRealProducts(data.products).filter(
        (p) => !p.excludeFromRiskTotal && p.category !== 'cash'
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

  // 当前新阶段在途主力策略（不含已清盘基金与近乎封盘的东方财富股票）
  const runningProductStats = useMemo(
    () => productStats.filter((s) => !s.analytics.isClosed && !s.analytics.isWindingDown),
    [productStats]
  );

  // 历史退出与封盘归档（招商银行基金在前，东方财富股票在后）
  const archivedProductStats = useMemo(
    () => [
      ...productStats.filter((s) => s.analytics.isClosed),
      ...productStats.filter((s) => s.analytics.isWindingDown),
    ],
    [productStats]
  );

  // 资产配置分布保留全部有市值的账户（含东方财富遗留尾仓 ¥4万），确保与总资产一致
  const nonZeroMarketStats = useMemo(
    () => productStats.filter((s) => !s.analytics.isClosed && s.analytics.latestValue > 0),
    [productStats]
  );

  const stageItemMap = useMemo(
    () => new Map(summary.currentStage.items.map((item) => [item.productId, item])),
    [summary.currentStage.items]
  );

  const stageBreakdownMap = useMemo(() => {
    const m = new Map<string, ProductStageBreakdown>();
    for (const { product, analytics } of runningProductStats) {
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
  }, [runningProductStats, data.profitRecords, data.commissionRecords]);

  const priorPhaseItems = useMemo(
    () =>
      runningProductStats
        .map(({ product, analytics }) => ({
          product,
          analytics,
          bd: stageBreakdownMap.get(product.id),
        }))
        .filter(
          (
            item
          ): item is {
            product: (typeof runningProductStats)[number]['product'];
            analytics: (typeof runningProductStats)[number]['analytics'];
            bd: ProductStageBreakdown;
          } => Boolean(item.bd && item.bd.hasPriorPhaseHistory)
        ),
    [runningProductStats, stageBreakdownMap]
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
      name: s.product.platform ? `${s.product.platform} · ${s.product.name}` : s.product.name,
      value: Math.round(s.analytics.latestValue),
      pct: total > 0 ? (s.analytics.latestValue / total) * 100 : 0,
      color: pal.series[idx % pal.series.length],
    }));
  }, [nonZeroMarketStats, theme]);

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
    .map((it) => `${it.platform.replace('期货', '')} ${fmtCurrencyCompact(it.invested, lang)}`)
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
                <div className="kh-label">当期主力投入</div>
                <div className="num mt-2 text-[1.65rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
                  {fmtCurrencyCompact(currentStage.totalInvested, lang)}
                </div>
                <div className="num mt-2 text-[0.72rem] text-[var(--text-tertiary)]">
                  {stageBreakdownText} · 股票 ¥0
                </div>
              </div>

              <div className="p-5 sm:border-b xl:border-b-0 border-[var(--border-subtle)]">
                <div className="kh-label">当期最新估值</div>
                <div className="num mt-2 text-[1.65rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
                  {fmtCurrencyCompact(currentStage.totalValuation, lang)}
                </div>
                <div className="num mt-2 text-[0.72rem] text-[var(--text-tertiary)]">
                  {currentStage.items
                    .map(
                      (it) =>
                        `${it.platform.replace('期货', '')} ${fmtCurrencyCompact(it.latestValue, lang)}`
                    )
                    .join(' + ')}
                </div>
              </div>

              <div className="p-5 sm:border-r xl:border-r-0 border-[var(--border-subtle)]">
                <div className="kh-label">当期阶段盈亏</div>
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
                  市值差 {currentStage.directMarketPnl >= 0 ? '+' : ''}
                  {fmtCurrencyCompact(currentStage.directMarketPnl, lang)}
                  {currentStage.totalRetainedProfit > 0
                    ? ` · 含落袋留存 +${fmtCurrencyCompact(currentStage.totalRetainedProfit, lang)}`
                    : ''}
                </div>
              </div>

              <div className="p-5">
                <div className="kh-label">{t('totalAum')}（含历史尾仓）</div>
                <div className="num mt-2 text-[1.65rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
                  {fmtCurrencyCompact(summary.totalAum, lang)}
                </div>
                <div className="num mt-2 text-[0.72rem] text-[var(--text-tertiary)]">
                  当期主力 {fmtCurrencyCompact(currentStage.totalValuation, lang)}
                  {currentStage.legacyTailValue > 0
                    ? ` + 股票尾仓 ${fmtCurrencyCompact(currentStage.legacyTailValue, lang)}`
                    : ''}
                </div>
              </div>
            </section>

            {/* 当前阶段运行策略台账（左 1 列策略名 + 右侧上下双分支区分「在途现值 / 当期已落袋」及淡色加总） */}
            <section className="kh-card p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="kh-section-title">{t('productListTitle')}（当前运行阶段）</h3>
                  <p className="kh-section-sub">
                    在途本金估值与当期已落袋利润分列呈现，底部淡色标注当期及全周期加总，点击任意策略进入深度详情
                  </p>
                </div>
                <span className="num text-xs text-[var(--text-tertiary)]">
                  {runningProductStats.length} 只主力策略运行中
                </span>
              </div>

              <div className="kh-squircle overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
                {/* 桌面端列头 */}
                <div className="hidden md:grid md:grid-cols-[240px_1fr] border-b border-[var(--border)] bg-[var(--surface-2)] text-[0.7rem] font-semibold text-[var(--text-tertiary)]">
                  <div className="px-4 py-2.5 border-r border-[var(--border-subtle)]">
                    策略 / 当前阶段
                  </div>
                  <div className="grid grid-cols-[96px_1fr_1fr_1.1fr_1.05fr] items-center gap-3 pl-6 pr-4 py-2.5">
                    <span>分支口径</span>
                    <span className="text-right">当期投入本金 / 明细</span>
                    <span className="text-right">当前最新估值 / 已落袋</span>
                    <span className="text-right">变动 / 净值收益</span>
                    <span className="text-right">当期{t('maxDrawdown')}</span>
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
                        className={`grid grid-cols-1 md:grid-cols-[240px_1fr] transition-colors ${
                          onInspectProduct ? 'cursor-pointer group hover:bg-[var(--surface-hover)]/45' : ''
                        }`}
                      >
                        {/* 左列：策略标识 + 状态 + 当前阶段 */}
                        <div className="flex flex-col justify-center gap-1 px-4 py-3.5 md:border-r md:border-[var(--border-subtle)] bg-[var(--surface-2)]/35">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[0.86rem] text-[var(--text-primary)] group-hover:text-[var(--brand)] transition-colors">
                              {product.platform} · {product.name}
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
                              : product.platform}
                          </div>
                        </div>

                        {/* 右列：上下双分支（账户在途 + 当期已落袋）与淡色小字加总 */}
                        <div className="flex flex-col justify-center">
                          {hasDualBranch && bd ? (
                            <>
                              <div className="kh-branch-list">
                                {/* 上分支：在途本金与估值 */}
                                <div className="kh-branch-item">
                                  <div className="grid grid-cols-2 sm:grid-cols-[96px_1fr_1fr_1.1fr_1.05fr] items-center gap-x-3 gap-y-1.5 py-3 pr-4">
                                    <div className="flex items-center gap-1.5">
                                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)] shrink-0" />
                                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                                        账户在途
                                      </span>
                                    </div>
                                    <div className="num text-right">
                                      <div className="text-[0.84rem] font-semibold text-[var(--text-primary)]">
                                        {fmtCurrency(invested)}
                                      </div>
                                      {analytics.currentPhase?.managerMargin ? (
                                        <div className="text-[0.66rem] text-[var(--text-tertiary)]">
                                          另含操盘手保证金{' '}
                                          {fmtCurrencyCompact(
                                            analytics.currentPhase.managerMargin,
                                            lang
                                          )}
                                        </div>
                                      ) : null}
                                    </div>
                                    <div className="num text-right">
                                      <div className="text-[0.86rem] font-bold text-[var(--text-primary)]">
                                        {fmtCurrency(analytics.latestValue)}
                                      </div>
                                      <div className="text-[0.66rem] text-[var(--text-tertiary)]">
                                        账户现值
                                      </div>
                                    </div>
                                    <div className="num text-right">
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
                                        净值 {fmtNav(analytics.currentPhaseUnitNav)} (
                                        {fmtSignedPct(analytics.currentPhaseReturn)})
                                      </div>
                                    </div>
                                    <div className="num text-right">
                                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                                        -{fmtPct(analytics.currentPhaseMaxDrawdown)}
                                      </div>
                                      <div className="text-[0.66rem] text-[var(--text-tertiary)]">
                                        当前阶段
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {/* 下分支：当期已落袋利润 */}
                                <div className="kh-branch-item border-t border-dashed border-[var(--border-subtle)]">
                                  <div className="grid grid-cols-2 sm:grid-cols-[96px_1fr_1fr_1.1fr_1.05fr] items-center gap-x-3 gap-y-1.5 py-2.5 pr-4">
                                    <div className="flex items-center gap-1.5">
                                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--up)] shrink-0" />
                                      <span className="text-xs font-semibold text-[var(--up)]">
                                        当期已落袋
                                      </span>
                                    </div>
                                    <div className="num text-right text-[0.72rem] text-[var(--text-tertiary)]">
                                      总提取 {fmtCurrencyCompact(bd.currentExtracted, lang)} · 分成 -
                                      {fmtCurrencyCompact(bd.currentCommission, lang)}
                                    </div>
                                    <div className="num text-right">
                                      <div className="text-[0.86rem] font-bold text-[var(--up)]">
                                        +{fmtCurrency(retained)}
                                      </div>
                                      <div className="text-[0.66rem] text-[var(--text-tertiary)]">
                                        我方净留存
                                      </div>
                                    </div>
                                    <div className="sm:col-span-2 text-right text-[0.68rem] text-[var(--text-tertiary)]">
                                      阶段三已实现利润（不计入在途账户现值）
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* 淡色小字加总条 */}
                              <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-2)]/55 px-4 py-2 text-[0.7rem] leading-relaxed text-[var(--text-tertiary)] flex flex-col gap-0.5">
                                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                                  <span>
                                    当期加总：账户 {fmtCurrency(analytics.latestValue)} + 已落袋{' '}
                                    {fmtCurrency(retained)} ={' '}
                                    <span className="num font-medium text-[var(--text-secondary)]">
                                      {fmtCurrency(combinedVal)}
                                    </span>
                                  </span>
                                  <span className="num">
                                    当期净盈亏{' '}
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
                                      全周期加总（含前序{' '}
                                      {fmtCurrencyCompact(bd.priorPeakPrincipal, lang)}
                                      阶段与中途分红）：账户 {fmtCurrency(analytics.latestValue)} +
                                      累计净分红 {fmtCurrency(bd.allCycleRetained)} ={' '}
                                      <span className="num font-medium text-[var(--text-secondary)]">
                                        {fmtCurrency(bd.allCycleTotalValue)}
                                      </span>
                                    </span>
                                    <span className="num">
                                      全周期净盈亏{' '}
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
                            <div className="grid grid-cols-2 sm:grid-cols-[96px_1fr_1fr_1.1fr_1.05fr] items-center gap-x-3 gap-y-1.5 pl-4 md:pl-6 pr-4 py-3.5">
                              <div className="flex items-center gap-1.5">
                                <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)] shrink-0" />
                                <span className="text-xs font-semibold text-[var(--text-primary)]">
                                  账户在途
                                </span>
                              </div>
                              <div className="num text-right text-[0.84rem] font-semibold text-[var(--text-primary)]">
                                {fmtCurrency(invested)}
                              </div>
                              <div className="num text-right text-[0.86rem] font-bold text-[var(--text-primary)]">
                                {fmtCurrency(analytics.latestValue)}
                              </div>
                              <div className="num text-right">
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
                                  净值 {fmtNav(analytics.currentPhaseUnitNav)} (
                                  {fmtSignedPct(analytics.currentPhaseReturn)}
                                  {analytics.currentPhaseDrawdownIsNotional ? ' 名义' : ''})
                                </div>
                              </div>
                              <div className="num text-right">
                                <div className="text-xs font-semibold text-[var(--text-primary)]">
                                  -{fmtPct(analytics.currentPhaseMaxDrawdown)}
                                </div>
                                {analytics.currentPhase && (
                                  <div className="text-[0.66rem] text-[var(--text-tertiary)]">
                                    {analytics.currentPhaseDrawdownIsNotional
                                      ? '当前阶段 · 名义'
                                      : '当前阶段'}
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
                    当期主力策略合计（股票与历史基金当期投入 ¥0）
                  </span>
                  <div className="num flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="text-[var(--text-tertiary)]">
                      当期投入{' '}
                      <strong className="text-[var(--text-primary)]">
                        {fmtCurrency(currentStage.totalInvested)}
                      </strong>
                    </span>
                    <span className="text-[var(--text-tertiary)]">
                      在途估值{' '}
                      <strong className="text-[var(--text-primary)]">
                        {fmtCurrency(currentStage.totalValuation)}
                      </strong>
                    </span>
                    {currentStage.totalRetainedProfit > 0 && (
                      <span className="font-semibold text-[var(--up)]">
                        当期落袋 +{fmtCurrency(currentStage.totalRetainedProfit)}
                      </span>
                    )}
                    <span
                      className="font-bold"
                      style={{
                        color: currentStage.totalStagePnl >= 0 ? 'var(--up)' : 'var(--down)',
                      }}
                    >
                      当期净盈亏 {currentStage.totalStagePnl >= 0 ? '+' : ''}
                      {fmtCurrency(currentStage.totalStagePnl)} (
                      {fmtSignedPct(currentStage.totalStageReturn)})
                    </span>
                  </div>
                </div>
              </div>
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
                                {product.platform} · {product.name}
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
                                {product.platform} · {product.name}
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
                            primaryLabel={product.name}
                            benchmarkLabel={resolved.label || undefined}
                            excessLabel={t('excessReturn')}
                            navModeLabel={t('navViewMode')}
                            maxDrawdownLabel={t('maxDrawdown')}
                            theme={theme}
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
                                  {product.platform} · {product.name}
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
                            primaryLabel={product.name}
                            benchmarkLabel={resolved.label || undefined}
                            excessLabel={t('excessReturn')}
                            navModeLabel={t('navViewMode')}
                            maxDrawdownLabel={t('maxDrawdown')}
                            theme={theme}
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
                完整保留历史初始投入、已清盘基金、近乎封盘股票以及跨阶段累计分润与保本兑付结构，与当期运行分开核算
              </span>
            </div>

            {/* 全周期累计 4 栏总账条（次级浅底与当期明确区隔） */}
            <section className="kh-kpi-strip grid grid-cols-1 divide-y divide-[var(--border-subtle)] bg-[var(--surface-2)] sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
              <div className="p-5 sm:border-b sm:border-r xl:border-b-0 xl:border-r-0 border-[var(--border-subtle)]">
                <div className="kh-label">初始出资总盘（全周期）</div>
                <div className="num mt-2 text-2xl font-extrabold text-[var(--text-primary)] leading-none">
                  {fmtCurrencyCompact(summary.totalContributorPrincipal, lang)}
                </div>
                <div className="num mt-2 text-[0.72rem] text-[var(--text-tertiary)]">
                  保本 {fmtCurrencyCompact(summary.protectedPrincipalTotal, lang)} + 自有{' '}
                  {fmtCurrencyCompact(summary.managerOwnPrincipal, lang)}
                </div>
              </div>

              <div className="p-5 sm:border-b xl:border-b-0 border-[var(--border-subtle)]">
                <div className="kh-label">全周期跨阶段累计盈亏</div>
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
                  跨阶段净投入 {fmtCurrencyCompact(summary.totalRiskInvested, lang)} · 招行清盘{' '}
                  {fmtCurrencyCompact(summary.closedRealizedPnl, lang)}
                </div>
              </div>

              <div className="p-5 sm:border-r xl:border-r-0 border-[var(--border-subtle)]">
                <div className="kh-label">全周期累计提取净留存</div>
                <div className="num mt-2 text-2xl font-extrabold text-[var(--up)] leading-none">
                  +{fmtCurrencyCompact(summary.totalExtractedProfit - summary.totalCommissionPaid, lang)}
                </div>
                <div className="num mt-2 text-[0.72rem] text-[var(--text-tertiary)]">
                  总提取 {fmtCurrencyCompact(summary.totalExtractedProfit, lang)} · 分成 -
                  {fmtCurrencyCompact(summary.totalCommissionPaid, lang)}
                </div>
              </div>

              <div className="p-5">
                <div className="kh-label">{t('protectedLiabilityTotal')}</div>
                <div className="num mt-2 text-2xl font-extrabold text-[var(--text-primary)] leading-none">
                  {fmtCurrencyCompact(summary.totalProtectedLiability, lang)}
                </div>
                <div className="num mt-2 text-[0.72rem] text-[var(--text-tertiary)]">
                  已付利息 {fmtCurrencyCompact(summary.totalInterestPaid, lang)} · 待结{' '}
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
                    当期新增投入均为 ¥0
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="kh-table">
                    <thead>
                      <tr>
                        <th>{t('productName')}</th>
                        <th>{t('status')}</th>
                        <th>{t('closedDateLabel')}</th>
                        <th className="text-right">历史原投入</th>
                        <th className="text-right">{t('transferredOutLabel')}</th>
                        <th className="text-right">{t('tailPositionLabel')}</th>
                        <th className="text-right">历史累计盈亏</th>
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
                                {product.name}
                              </div>
                              <div className="text-xs text-[var(--text-tertiary)]">
                                {product.platform} · 当期投入 ¥0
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
                              {analytics.totalPnl >= 0 ? '+' : ''}
                              {fmtCurrency(analytics.totalPnl)} ({fmtSignedPct(analytics.simpleReturn)})
                            </td>
                            <td className="text-xs font-medium text-[var(--brand)]">
                              {targetProd ? `→ ${targetProd.platform} · ${targetProd.name}` : '-'}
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
                        前序阶段结转与中途已落袋分红
                      </span>
                      <span className="text-[0.7rem] text-[var(--text-tertiary)]">
                        完整记录前序阶段的本金回撤与中途净分红，避免仅看账面跌幅遗漏已实现收益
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
                        <div className="grid grid-cols-1 md:grid-cols-[240px_1fr]">
                          <div className="flex flex-col justify-center gap-1 px-4 py-3 md:border-r md:border-[var(--border-subtle)] bg-[var(--surface-2)]/45">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[0.84rem] text-[var(--text-secondary)] group-hover:text-[var(--brand)] transition-colors">
                                {product.platform} · {product.name}
                              </span>
                              {onInspectProduct && (
                                <ArrowUpRight
                                  size={13}
                                  className="shrink-0 text-[var(--text-tertiary)] group-hover:text-[var(--brand)]"
                                />
                              )}
                            </div>
                            <span className="kh-status-dot text-[var(--text-tertiary)]">
                              前序已结转至当前阶段
                            </span>
                            <div className="text-[0.7rem] text-[var(--text-tertiary)]">
                              前序阶段（{fmtCurrencyCompact(bd.priorPeakPrincipal, lang)}周期
                              {bd.priorSpanLabel ? ` · ${bd.priorSpanLabel}` : ''}）
                            </div>
                          </div>

                          <div className="flex flex-col justify-center">
                            <div className="kh-branch-list">
                              <div className="kh-branch-item">
                                <div className="grid grid-cols-2 sm:grid-cols-[96px_1fr_1fr_1.1fr_1.05fr] items-center gap-x-3 gap-y-1 py-2.5 pr-4">
                                  <div className="flex items-center gap-1.5">
                                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--text-tertiary)] shrink-0" />
                                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                                      本金结转
                                    </span>
                                  </div>
                                  <div className="num text-right">
                                    <div className="text-[0.82rem] text-[var(--text-secondary)]">
                                      {fmtCurrency(bd.priorPeakPrincipal)}
                                    </div>
                                    <div className="text-[0.65rem] text-[var(--text-tertiary)]">
                                      历史原投入
                                    </div>
                                  </div>
                                  <div className="num text-right">
                                    <div className="text-[0.82rem] font-semibold text-[var(--text-primary)]">
                                      {fmtCurrency(bd.priorAccountEndValue)}
                                    </div>
                                    <div className="text-[0.65rem] text-[var(--text-tertiary)]">
                                      结转至阶段三
                                    </div>
                                  </div>
                                  <div className="num text-right sm:col-span-2">
                                    <div className="text-xs font-semibold text-[var(--down)]">
                                      {fmtCurrency(bd.priorAccountLoss)} (
                                      {fmtSignedPct(bd.priorAccountLossRate)})
                                    </div>
                                    <div className="text-[0.66rem] text-[var(--text-tertiary)]">
                                      账面本金回撤
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div className="kh-branch-item border-t border-dashed border-[var(--border-subtle)]">
                                <div className="grid grid-cols-2 sm:grid-cols-[96px_1fr_1fr_1.1fr_1.05fr] items-center gap-x-3 gap-y-1 py-2.5 pr-4">
                                  <div className="flex items-center gap-1.5">
                                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--up)] shrink-0" />
                                    <span className="text-xs font-semibold text-[var(--up)]">
                                      中途分红
                                    </span>
                                  </div>
                                  <div className="num text-right text-[0.72rem] text-[var(--text-tertiary)]">
                                    {bd.priorPhaseDetails
                                      .filter((d) => d.ownerRetained > 0)
                                      .map(
                                        (d) =>
                                          `${d.label.split('（')[0]} +${fmtCurrency(d.ownerRetained)}`
                                      )
                                      .join(' · ')}
                                  </div>
                                  <div className="num text-right">
                                    <div className="text-[0.84rem] font-bold text-[var(--up)]">
                                      +{fmtCurrency(bd.priorRetained)}
                                    </div>
                                    <div className="text-[0.65rem] text-[var(--text-tertiary)]">
                                      中途已落袋净留存
                                    </div>
                                  </div>
                                  <div className="num text-right sm:col-span-2 text-[0.68rem] text-[var(--text-tertiary)]">
                                    总提取 {fmtCurrency(bd.priorExtracted)} · 管理人分成 -
                                    {fmtCurrency(bd.priorCommission)}
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-2)]/55 px-4 py-2 text-[0.7rem] text-[var(--text-tertiary)] flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                              <span>
                                计入中途分红后前序加总：结转 {fmtCurrency(bd.priorAccountEndValue)}{' '}
                                + 中途分红 {fmtCurrency(bd.priorRetained)} ={' '}
                                <span className="num font-medium text-[var(--text-secondary)]">
                                  {fmtCurrency(bd.priorAccountEndValue + bd.priorRetained)}
                                </span>
                                （较账面回撤减亏 {fmtCurrency(bd.priorRetained)}）
                              </span>
                              <span className="num">
                                前序净盈亏{' '}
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

                    <div className="mb-4 grid grid-cols-3 divide-x divide-[var(--border-subtle)] rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] py-2.5 kh-squircle">
                      <div className="px-3.5">
                        <div className="text-[0.68rem] text-[var(--text-tertiary)]">
                          {t('protectedPrincipal')}
                        </div>
                        <div className="num mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                          {fmtCurrencyCompact(summary.protectedPrincipalTotal, lang)}
                        </div>
                      </div>
                      <div className="px-3.5">
                        <div className="text-[0.68rem] text-[var(--text-tertiary)]">
                          {t('managerOwnCapital')}
                        </div>
                        <div className="num mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                          {fmtCurrencyCompact(summary.managerOwnPrincipal, lang)}
                        </div>
                      </div>
                      <div className="px-3.5">
                        <div className="text-[0.68rem] text-[var(--text-tertiary)]">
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
                              {row.name}{' '}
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
                              {row.fixedRate != null ? fmtCurrencyExact(row.unpaidInterest) : '-'}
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
                    {data.profitRecords.length} 笔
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
                    {data.commissionRecords.length} 笔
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
                    {data.interestRecords.length} 笔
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
                    {summary.closedProductCount} 只已清盘策略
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
                  {data.profitRecords.length} 笔
                </span>
              </div>
              <div className="max-h-[320px] overflow-y-auto">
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
                            {data.products.find((p) => p.id === r.productId)?.name || r.productId}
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
                  {data.commissionRecords.length} 笔
                </span>
              </div>
              <div className="max-h-[320px] overflow-y-auto">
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
                          <td className="text-xs font-medium">{r.managerName}</td>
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
                  {data.interestRecords.length} 笔
                </span>
              </div>
              <div className="max-h-[320px] overflow-y-auto">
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
                      .map((r) => (
                        <tr key={r.id}>
                          <td className="num text-xs text-[var(--text-secondary)]">{r.date}</td>
                          <td className="text-xs font-medium">
                            {data.investors.find((i) => i.id === r.investorId)?.name ||
                              r.investorId}
                          </td>
                          <td className="num text-right text-xs font-semibold text-[var(--brand)]">
                            -{fmtCurrency(r.amount)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
