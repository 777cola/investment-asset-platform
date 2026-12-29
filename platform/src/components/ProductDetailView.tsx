import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  Coins,
  FileText,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { PremiumNavChart, type NavChartPoint } from './PremiumNavChart';
import { alignBenchmarkValue, resolveProductBenchmark } from '../pages/investor/NavComparisonCard';
import {
  computeProductAnalytics,
  computeProductPhaseAnalytics,
  fmtCurrency,
  fmtCurrencyCompact,
  fmtNav,
  fmtPct,
  fmtSignedPct,
} from '../core/finance';
import type {
  BenchmarkSeries,
  CommissionRecord,
  ProductStatus,
  ProductV2,
  ProfitRecord,
} from '../core/schema';
import type { I18nKey, Lang } from '../i18n/dict';
import {
  localizeManagerName,
  localizePhaseField,
  localizePlatformName,
  localizeProductName,
  localizeProductNotes,
  tr,
} from '../i18n/localize';

interface ProductDetailViewProps {
  products: ProductV2[];
  selectedProductId: string;
  onSelectProduct?: (productId: string) => void;
  profitRecords: ProfitRecord[];
  commissionRecords: CommissionRecord[];
  benchmarks: BenchmarkSeries;
  theme: 'light' | 'dark';
  lang: Lang;
  t: (key: I18nKey) => string;
  onBack?: () => void;
  hideProductSwitcher?: boolean;
}

export function ProductDetailView({
  products,
  selectedProductId,
  onSelectProduct,
  profitRecords,
  commissionRecords,
  benchmarks,
  theme,
  lang,
  t,
  onBack,
  hideProductSwitcher = false,
}: ProductDetailViewProps) {
  const realProducts = useMemo(
    () => products.filter((p) => !p.demo && p.category !== 'cash'),
    [products]
  );

  const product =
    realProducts.find((p) => p.id === selectedProductId) || realProducts[0] || null;

  const orderedPhases = useMemo(() => {
    if (!product) return [];
    return [...product.phases].sort((a, b) =>
      (a.startDate || '').localeCompare(b.startDate || '')
    );
  }, [product]);

  const defaultPhaseId =
    orderedPhases.length > 0 ? orderedPhases[orderedPhases.length - 1].id : 'all';
  const [selectedPhaseId, setSelectedPhaseId] = useState<string>(defaultPhaseId);

  useEffect(() => {
    setSelectedPhaseId(
      orderedPhases.length > 0 ? orderedPhases[orderedPhases.length - 1].id : 'all'
    );
  }, [product?.id, orderedPhases]);

  const analytics = useMemo(
    () => (product ? computeProductAnalytics(product, profitRecords) : null),
    [product, profitRecords]
  );

  const activePhase = useMemo(() => {
    if (!product || !analytics) return null;
    return computeProductPhaseAnalytics(
      product,
      analytics,
      profitRecords,
      commissionRecords,
      selectedPhaseId
    );
  }, [product, analytics, profitRecords, commissionRecords, selectedPhaseId]);

  const allPhasesComparison = useMemo(() => {
    if (!product || !analytics || orderedPhases.length === 0) return [];
    return [
      ...orderedPhases.map((ph) =>
        computeProductPhaseAnalytics(product, analytics, profitRecords, commissionRecords, ph.id)
      ),
      computeProductPhaseAnalytics(product, analytics, profitRecords, commissionRecords, 'all'),
    ];
  }, [product, analytics, orderedPhases, profitRecords, commissionRecords]);

  const statusMeta = (status: ProductStatus) => {
    if (status === 'closed') {
      return { label: t('statusClosed'), color: 'var(--down)' };
    }
    if (status === 'winding_down') {
      return { label: t('statusWindingDown'), color: 'var(--warn)' };
    }
    return { label: t('statusActive'), color: 'var(--up)' };
  };

  const phaseLabel = (ph: { label: string; labelHant?: string; labelEn?: string }) =>
    lang === 'en' ? ph.labelEn || ph.label : lang === 'zh-hant' ? ph.labelHant || ph.label : ph.label;

  const chartInfo = useMemo(() => {
    if (!product || !analytics || !activePhase) {
      return {
        points: [] as NavChartPoint[],
        benchLabel: undefined as string | undefined,
        benchDetail: undefined as string | undefined,
        notionalRet: null as number | null,
        notionalAlpha: null as number | null,
      };
    }
    const resolved = resolveProductBenchmark(product, products, benchmarks, t);
    const sortedBench = [...resolved.data].sort((a, b) => a.date.localeCompare(b.date));
    const exactMap = new Map(sortedBench.map((b) => [b.date, b.value]));
    const notionalMap = new Map((product.notionalNavHistory || []).map((n) => [n.date, n.value]));
    const pts: NavChartPoint[] = activePhase.navPoints.map((pt) => ({
      date: pt.date,
      primary: pt.displayNav,
      notional: notionalMap.get(pt.date) ?? null,
      cumulative: null,
      benchmark: alignBenchmarkValue(sortedBench, exactMap, pt.date, resolved.exactOnly),
    }));
    const notionalPts = pts.filter((p) => p.notional != null && p.notional > 0);
    let notionalRet: number | null = null;
    let notionalAlpha: number | null = null;
    if (notionalPts.length >= 2) {
      const n0 = notionalPts[0].notional!;
      const n1 = notionalPts[notionalPts.length - 1].notional!;
      notionalRet = n1 / n0 - 1;
      const b0 = notionalPts.find((p) => p.benchmark != null && p.benchmark > 0)?.benchmark ?? null;
      const b1 =
        [...notionalPts].reverse().find((p) => p.benchmark != null && p.benchmark > 0)?.benchmark ??
        null;
      if (b0 && b1) {
        notionalAlpha = notionalRet - (b1 / b0 - 1);
      }
    }
    return {
      points: pts,
      benchLabel: resolved.label || undefined,
      benchDetail: resolved.detail,
      notionalRet,
      notionalAlpha,
    };
  }, [product, analytics, activePhase, products, benchmarks, t]);

  if (!product || !analytics || !activePhase) {
    return (
      <div className="kh-card p-8 text-center text-sm text-[var(--text-tertiary)]">
        {t('noData')}
      </div>
    );
  }

  const st = statusMeta(analytics.status);
  const targetProd = product.transition?.targetProductId
    ? products.find((p) => p.id === product.transition?.targetProductId)
    : null;
  const managerSharePct =
    activePhase.extractedProfit > 0
      ? Math.min(100, (activePhase.managerCommission / activePhase.extractedProfit) * 100)
      : 0;
  const ownerRetainedPct =
    activePhase.extractedProfit > 0 ? Math.max(0, 100 - managerSharePct) : 0;

  const hasPhaseTerms = Boolean(
    activePhase.phase &&
      (activePhase.phase.capitalStructure ||
        activePhase.phase.cooperationTerms ||
        activePhase.phase.statusNote)
  );

  return (
    <div className="flex flex-col gap-6">
      {/* 顶部标题栏 + 产品快速切换条 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-3">
          {onBack && (
            <button type="button" onClick={onBack} className="kh-btn kh-btn-ghost kh-btn-sm">
              <ArrowLeft size={14} />
              <span>{t('backHome')}</span>
            </button>
          )}
          <div>
            <h1 className="text-[1.35rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-tight">
              {t('productDetailTitle')}
            </h1>
            <p className="mt-1 text-xs text-[var(--text-tertiary)]">{t('productDetailSub')}</p>
          </div>
        </div>

        {!hideProductSwitcher && realProducts.length > 1 && onSelectProduct && (
          <div className="kh-segmented flex-wrap max-w-full">
            {realProducts.map((p) => {
              const active = p.id === product.id;
              const pSt = statusMeta(p.status || 'active');
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectProduct(p.id)}
                  className={`kh-segmented-btn ${active ? 'is-active' : ''}`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full shrink-0"
                    style={{ background: pSt.color }}
                  />
                  <span>
                    {localizePlatformName(p.platform, lang)} · {localizeProductName(p.name, lang)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 策略主档头卡片 + 阶段切换栏 + 统一细线 6 指标条 */}
      <section className="kh-card overflow-hidden">
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 max-w-3xl">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">
                  {localizePlatformName(product.platform, lang)} ·{' '}
                  {localizeProductName(product.name, lang)}
                </h2>
                <span className="kh-status-dot" style={{ color: st.color }}>
                  {st.label}
                </span>
                {targetProd && (
                  <span className="rounded-[6px] bg-[var(--brand-soft)] px-2 py-0.5 text-xs font-medium text-[var(--brand)]">
                    {t('rotationRedirectedTo')} → {localizePlatformName(targetProd.platform, lang)}{' '}
                    · {localizeProductName(targetProd.name, lang)}
                  </span>
                )}
              </div>
              {product.notes && (
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {localizeProductNotes(product.id, product.notes, lang)}
                </p>
              )}
            </div>

            <div className="text-right shrink-0">
              <div className="kh-label">{t('marketValue')}</div>
              <div className="num mt-1 text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
                {fmtCurrency(analytics.latestValue)}
              </div>
              <div className="num mt-0.5 text-xs text-[var(--text-tertiary)]">
                {t('snapshotLabel')} {analytics.latestValueDate || '-'}
              </div>
            </div>
          </div>

          {/* 阶段切换下划线导航栏 */}
          {orderedPhases.length > 0 && (
            <div className="mt-5 -mb-5 sm:-mb-6 flex flex-wrap items-center gap-5 border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                onClick={() => setSelectedPhaseId('all')}
                className="relative pb-3 text-xs font-semibold transition-colors cursor-pointer bg-transparent border-0"
                style={{
                  color:
                    selectedPhaseId === 'all' ? 'var(--brand)' : 'var(--text-secondary)',
                }}
              >
                {t('allPhases')}
                {selectedPhaseId === 'all' && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[var(--brand)]" />
                )}
              </button>
              {orderedPhases.map((ph) => {
                const isAct = selectedPhaseId === ph.id;
                return (
                  <button
                    key={ph.id}
                    type="button"
                    onClick={() => setSelectedPhaseId(ph.id)}
                    className="relative pb-3 text-xs font-semibold transition-colors cursor-pointer bg-transparent border-0"
                    style={{
                      color: isAct ? 'var(--brand)' : 'var(--text-secondary)',
                    }}
                  >
                    {phaseLabel(ph)}
                    {isAct && (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[var(--brand)]" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 6 指标细线分隔条 */}
        <div className="grid grid-cols-2 divide-x divide-y divide-[var(--border-subtle)] border-t border-[var(--border)] bg-[var(--surface-2)] md:grid-cols-3 xl:grid-cols-6 xl:divide-y-0">
          <div className="p-4">
            <div className="kh-label">{t('phaseStartEndEquity')}</div>
            <div className="num mt-1.5 text-[1.05rem] font-extrabold text-[var(--text-primary)]">
              {fmtCurrencyCompact(activePhase.endValue, lang)}
            </div>
            <div className="num mt-1 text-[0.7rem] text-[var(--text-tertiary)]">
              {tr(lang, '期初', '期初', 'Start')} {fmtCurrencyCompact(activePhase.startValue, lang)}{' '}
              · {activePhase.spanDays} {t('daysUnit')}
            </div>
          </div>

          <div className="p-4">
            <div className="kh-label">{t('phaseReturnDd')}</div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span
                className="num text-[1.05rem] font-extrabold"
                style={{
                  color:
                    (chartInfo.notionalRet ?? activePhase.phaseReturn) >= 0
                      ? 'var(--up)'
                      : 'var(--down)',
                }}
              >
                {fmtSignedPct(chartInfo.notionalRet ?? activePhase.phaseReturn)}
              </span>
              {chartInfo.notionalRet != null && (
                <span className="text-[0.68rem] font-medium text-[var(--text-tertiary)]">
                  {t('nominalTag')}
                </span>
              )}
            </div>
            <div className="num mt-1 text-[0.7rem] text-[var(--text-tertiary)]">
              {chartInfo.notionalAlpha != null ? (
                <>
                  <span
                    className="font-semibold"
                    style={{ color: chartInfo.notionalAlpha >= 0 ? 'var(--up)' : 'var(--down)' }}
                  >
                    {tr(lang, '超额', '超額', 'Alpha')} {fmtSignedPct(chartInfo.notionalAlpha)}
                  </span>{' '}
                  · {t('maxDrawdown')} -
                  {fmtPct(activePhase.phaseNotionalMaxDrawdown ?? activePhase.phaseMaxDrawdown)}
                </>
              ) : (
                <>
                  {t('maxDrawdown')} -{fmtPct(activePhase.phaseMaxDrawdown)}
                </>
              )}
            </div>
          </div>

          <div className="p-4">
            <div className="kh-label">{t('phaseCashFlow')}</div>
            <div className="num mt-1.5 text-[1.05rem] font-extrabold text-[var(--text-primary)]">
              {activePhase.netCashFlow >= 0 ? '+' : ''}
              {fmtCurrencyCompact(activePhase.netCashFlow, lang)}
            </div>
            <div className="num mt-1 text-[0.7rem] text-[var(--text-tertiary)]">
              {tr(lang, '入', '入', 'In')} {fmtCurrencyCompact(activePhase.totalDeposits, lang)} /{' '}
              {tr(lang, '出', '出', 'Out')}{' '}
              {fmtCurrencyCompact(activePhase.totalWithdrawals, lang)}
            </div>
          </div>

          <div className="p-4">
            <div className="kh-label">{t('phaseProfitExtracted')}</div>
            <div className="num mt-1.5 text-[1.05rem] font-extrabold text-[var(--brand)]">
              +{fmtCurrencyCompact(activePhase.extractedProfit, lang)}
            </div>
            <div className="num mt-1 text-[0.7rem] text-[var(--text-tertiary)]">
              {tr(
                lang,
                `${activePhase.profitEntries.length} 笔结算提取`,
                `${activePhase.profitEntries.length} 筆結算提取`,
                `${activePhase.profitEntries.length} extractions`
              )}
            </div>
          </div>

          <div className="p-4">
            <div className="kh-label">{t('phaseManagerShare')}</div>
            <div className="num mt-1.5 text-[1.05rem] font-extrabold text-[var(--orange-500)]">
              -{fmtCurrencyCompact(activePhase.managerCommission, lang)}
            </div>
            <div className="num mt-1 text-[0.7rem] text-[var(--text-tertiary)]">
              {tr(
                lang,
                `${activePhase.commissionEntries.length} 笔 · 占 ${managerSharePct.toFixed(1)}%`,
                `${activePhase.commissionEntries.length} 筆 · 占 ${managerSharePct.toFixed(1)}%`,
                `${activePhase.commissionEntries.length} splits · ${managerSharePct.toFixed(1)}%`
              )}
            </div>
          </div>

          <div className="p-4">
            <div className="kh-label">{t('phaseOwnerRetained')}</div>
            <div className="num mt-1.5 text-[1.05rem] font-extrabold text-[var(--up)]">
              +{fmtCurrencyCompact(activePhase.ownerRetained, lang)}
            </div>
            <div className="num mt-1 text-[0.7rem] font-semibold text-[var(--up)]">
              {activePhase.ownerRetained > 0 && activePhase.startValue > 0
                ? tr(
                    lang,
                    `已落袋 · 含留存回报 ${fmtSignedPct((activePhase.endValue + activePhase.ownerRetained - activePhase.startValue) / activePhase.startValue)}`,
                    `已落袋 · 含留存回報 ${fmtSignedPct((activePhase.endValue + activePhase.ownerRetained - activePhase.startValue) / activePhase.startValue)}`,
                    `Realized · Incl. retained ${fmtSignedPct((activePhase.endValue + activePhase.ownerRetained - activePhase.startValue) / activePhase.startValue)}`
                  )
                : tr(
                    lang,
                    `留存率 ${ownerRetainedPct.toFixed(1)}%`,
                    `留存率 ${ownerRetainedPct.toFixed(1)}%`,
                    `Retained ${ownerRetainedPct.toFixed(1)}%`
                  )}
            </div>
          </div>
        </div>
      </section>

      {/* 阶段净值走势图 */}
      {chartInfo.points.length > 0 && (
        <section className="kh-card p-5 sm:p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp size={15} className="text-[var(--brand)]" />
              <h3 className="kh-section-title">
                {activePhase.phase
                  ? phaseLabel(activePhase.phase)
                  : `${localizeProductName(product.name, lang)} · ${t('allPhases')}`}
              </h3>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs text-[var(--text-tertiary)]">
              <Calendar size={12} />
              <span className="num">
                {activePhase.startDate || '-'} ~ {activePhase.endDate || '-'}
              </span>
            </div>
          </div>

          <PremiumNavChart
            key={`${product.id}-${selectedPhaseId}`}
            points={chartInfo.points}
            primaryLabel={localizeProductName(product.name, lang)}
            benchmarkLabel={chartInfo.benchLabel}
            benchmarkDetail={chartInfo.benchDetail}
            excessLabel={t('excessReturn')}
            navModeLabel={t('navViewMode')}
            maxDrawdownLabel={t('maxDrawdown')}
            theme={theme}
            lang={lang}
            height={320}
            showRangePills
            showZoom={chartInfo.points.length > 60}
          />
        </section>
      )}

      {/* 阶段出资结构与合作条款（单卡三栏细线排版，无多层框线） */}
      {hasPhaseTerms && activePhase.phase && (
        <section className="kh-card overflow-hidden">
          <div className="border-b border-[var(--border-subtle)] px-5 py-3.5 sm:px-6 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              {t('phaseCooperationTitle')}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {activePhase.phase.profitSplitRatio && (
                <span className="num rounded-[6px] bg-[var(--up-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--up)]">
                  {tr(lang, '分成', '分成', 'Split')} {activePhase.phase.profitSplitRatio}
                </span>
              )}
              {activePhase.phase.compensationReceived ? (
                <span className="num rounded-[6px] bg-[var(--up-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--up)]">
                  {t('compensationLabel')} +
                  {fmtCurrencyCompact(activePhase.phase.compensationReceived, lang)}
                </span>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] lg:grid-cols-3 lg:divide-y-0 lg:divide-x">
            {activePhase.phase.capitalStructure && (
              <div className="p-5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--brand)]">
                  <Coins size={13} />
                  <span>{t('capitalStructureLabel')}</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {localizePhaseField(
                    product.id,
                    activePhase.phase.id,
                    'capitalStructure',
                    activePhase.phase.capitalStructure,
                    lang
                  )}
                </p>
              </div>
            )}
            {activePhase.phase.cooperationTerms && (
              <div className="p-5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--up)]">
                  <ShieldCheck size={13} />
                  <span>{t('cooperationTermsLabel')}</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {localizePhaseField(
                    product.id,
                    activePhase.phase.id,
                    'cooperationTerms',
                    activePhase.phase.cooperationTerms,
                    lang
                  )}
                </p>
              </div>
            )}
            {activePhase.phase.statusNote && (
              <div className="p-5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--orange-500)]">
                  <FileText size={13} />
                  <span>{t('status')}</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {localizePhaseField(
                    product.id,
                    activePhase.phase.id,
                    'statusNote',
                    activePhase.phase.statusNote,
                    lang
                  )}
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 各运行阶段核心指标对比表 */}
      {allPhasesComparison.length > 1 && (
        <section className="kh-card p-5 sm:p-6">
          <div className="mb-4">
            <h3 className="kh-section-title">{t('phaseComparisonTitle')}</h3>
            <p className="kh-section-sub">
              {tr(
                lang,
                '点击任意阶段行可快速切换上方走势与结算明细',
                '點擊任意階段列可快速切換上方走勢與結算明細',
                'Click any phase row to switch the chart and ledgers above'
              )}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="kh-table">
              <thead>
                <tr>
                  <th>{tr(lang, '运行阶段', '運行階段', 'Operating Phase')}</th>
                  <th>{tr(lang, '时间区间', '時間區間', 'Date Range')}</th>
                  <th className="text-right">{tr(lang, '期初权益', '期初權益', 'Start Equity')}</th>
                  <th className="text-right">{tr(lang, '期末权益', '期末權益', 'End Equity')}</th>
                  <th className="text-right">{tr(lang, '阶段收益', '階段收益', 'Phase Return')}</th>
                  <th className="text-right">{t('maxDrawdown')}</th>
                  <th className="text-right">{t('phaseProfitExtracted')}</th>
                  <th className="text-right">{t('phaseManagerShare')}</th>
                  <th className="text-right">{t('phaseOwnerRetained')}</th>
                </tr>
              </thead>
              <tbody>
                {allPhasesComparison.map((row) => {
                  const isSel = row.phaseId === selectedPhaseId;
                  const isAll = row.phaseId === 'all';
                  return (
                    <tr
                      key={row.phaseId}
                      onClick={() => setSelectedPhaseId(row.phaseId)}
                      className="cursor-pointer"
                      style={{
                        background: isSel ? 'var(--brand-soft)' : undefined,
                        boxShadow: isSel ? 'inset 3px 0 0 var(--brand)' : undefined,
                        fontWeight: isAll ? 700 : undefined,
                      }}
                    >
                      <td>
                        <div className="font-semibold text-[var(--text-primary)]">
                          {row.phase ? phaseLabel(row.phase) : t('allPhases')}
                        </div>
                        {row.phase?.profitSplitRatio && (
                          <div className="mt-0.5 text-[0.7rem] text-[var(--text-tertiary)]">
                            {tr(lang, '分成', '分成', 'Split')} {row.phase.profitSplitRatio}
                            {row.phase.compensationReceived
                              ? ` · ${t('compensationLabel')} +${fmtCurrencyCompact(row.phase.compensationReceived, lang)}`
                              : ''}
                          </div>
                        )}
                      </td>
                      <td className="num text-xs text-[var(--text-secondary)]">
                        {row.startDate || '-'} ~ {row.endDate || '-'}
                      </td>
                      <td className="num text-right text-[var(--text-secondary)]">
                        {fmtCurrency(row.startValue)}
                      </td>
                      <td className="num text-right font-semibold">{fmtCurrency(row.endValue)}</td>
                      <td
                        className="num text-right font-bold"
                        style={{
                          color:
                            (row.phaseNotionalReturn ?? row.phaseReturn) >= 0
                              ? 'var(--up)'
                              : 'var(--down)',
                        }}
                      >
                        <div>{fmtSignedPct(row.phaseNotionalReturn ?? row.phaseReturn)}</div>
                        {row.phaseNotionalReturn != null && (
                          <div className="text-[0.68rem] font-normal text-[var(--text-tertiary)]">
                            {tr(
                              lang,
                              `名义 · 保证金 ${fmtSignedPct(row.phaseReturn)}`,
                              `名義 · 保證金 ${fmtSignedPct(row.phaseReturn)}`,
                              `Notional · Margin ${fmtSignedPct(row.phaseReturn)}`
                            )}
                          </div>
                        )}
                      </td>
                      <td className="num text-right text-[var(--text-secondary)]">
                        <div>
                          -{fmtPct(row.phaseNotionalMaxDrawdown ?? row.phaseMaxDrawdown)}
                        </div>
                        {row.phaseNotionalMaxDrawdown != null && (
                          <div className="text-[0.68rem] text-[var(--text-tertiary)]">
                            {t('notionalBasis')}
                          </div>
                        )}
                      </td>
                      <td className="num text-right font-semibold text-[var(--brand)]">
                        {row.extractedProfit > 0 ? `+${fmtCurrency(row.extractedProfit)}` : '-'}
                      </td>
                      <td className="num text-right font-semibold text-[var(--orange-500)]">
                        {row.managerCommission > 0 ? `-${fmtCurrency(row.managerCommission)}` : '-'}
                      </td>
                      <td className="num text-right font-bold text-[var(--up)]">
                        {row.extractedProfit > 0 ? `+${fmtCurrency(row.ownerRetained)}` : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 两栏明细：利润结算分成 + 出入金明细 */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="kh-card p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="kh-section-title">{t('profitSplitLedgerTitle')}</h3>
            {activePhase.extractedProfit > 0 && (
              <span className="num text-xs font-semibold text-[var(--up)]">
                {tr(lang, '留存', '留存', 'Retained')} +{fmtCurrency(activePhase.ownerRetained)} /{' '}
                {fmtCurrency(activePhase.extractedProfit)}
              </span>
            )}
          </div>

          {activePhase.extractedProfit > 0 && (
            <div className="mb-4 pb-4 border-b border-[var(--border-subtle)]">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-[var(--up)]">
                  {tr(lang, '我方净留存', '我方淨留存', 'Owner Retained')}{' '}
                  {ownerRetainedPct.toFixed(1)}% ({fmtCurrency(activePhase.ownerRetained)})
                </span>
                <span className="font-semibold text-[var(--orange-500)]">
                  {tr(lang, '管理人分成', '管理人分成', 'Manager Split')}{' '}
                  {managerSharePct.toFixed(1)}% ({fmtCurrency(activePhase.managerCommission)})
                </span>
              </div>
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-3)]">
                <div
                  className="h-full"
                  style={{ width: `${ownerRetainedPct}%`, background: 'var(--up)' }}
                />
                <div
                  className="h-full"
                  style={{ width: `${managerSharePct}%`, background: 'var(--orange-500)' }}
                />
              </div>
            </div>
          )}

          {activePhase.profitEntries.length === 0 && activePhase.commissionEntries.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-tertiary)]">
              {t('noProfitInPhase')}
            </div>
          ) : (
            <div className="overflow-x-auto">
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
                  {[
                    ...activePhase.profitEntries.map((r) => ({
                      id: r.id,
                      date: r.date,
                      kind: 'profit' as const,
                      amount: r.amount,
                      note: r.note,
                    })),
                    ...activePhase.commissionEntries.map((r) => ({
                      id: r.id,
                      date: r.date,
                      kind: 'commission' as const,
                      amount: r.amount,
                      note: `${localizeManagerName(r.managerName, lang)}${r.note ? ` · ${r.note}` : ''}`,
                    })),
                  ]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((item) => (
                      <tr key={item.id}>
                        <td className="num text-xs text-[var(--text-secondary)]">{item.date}</td>
                        <td>
                          <span
                            className="kh-status-dot"
                            style={{
                              color:
                                item.kind === 'profit' ? 'var(--brand)' : 'var(--orange-500)',
                            }}
                          >
                            {item.kind === 'profit' ? t('extractedProfit') : t('commissionPaid')}
                          </span>
                        </td>
                        <td
                          className="num text-right text-xs font-bold"
                          style={{
                            color: item.kind === 'profit' ? 'var(--up)' : 'var(--orange-500)',
                          }}
                        >
                          {item.kind === 'profit' ? '+' : '-'}
                          {fmtCurrency(item.amount)}
                        </td>
                        <td className="text-xs text-[var(--text-secondary)]">
                          {item.note || '-'}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="kh-card p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="kh-section-title">{t('cashFlowLedgerTitle')}</h3>
            <span className="num text-xs text-[var(--text-tertiary)]">
              {activePhase.transactions.length} {tr(lang, '笔', '筆', 'entries')}
            </span>
          </div>

          {activePhase.transactions.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-tertiary)]">
              {t('noTxInPhase')}
            </div>
          ) : (
            <div className="max-h-[340px] overflow-y-auto">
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
                  {[...activePhase.transactions]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((tx, idx) => (
                      <tr key={tx.id || `${tx.date}-${idx}`}>
                        <td className="num text-xs text-[var(--text-secondary)]">{tx.date}</td>
                        <td>
                          <span
                            className="kh-status-dot"
                            style={{ color: tx.type === 'deposit' ? 'var(--up)' : 'var(--down)' }}
                          >
                            {tx.type === 'deposit' ? t('deposit') : t('withdrawal')}
                          </span>
                        </td>
                        <td
                          className="num text-right text-xs font-bold"
                          style={{ color: tx.type === 'deposit' ? 'var(--up)' : 'var(--down)' }}
                        >
                          {tx.type === 'deposit' ? '+' : '-'}
                          {fmtCurrency(tx.amount)}
                        </td>
                        <td className="text-xs text-[var(--text-secondary)]">{tx.note || '-'}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* 可折叠每日权益与净值明细表 */}
      <section className="kh-card p-5 sm:p-6">
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-bold text-[var(--text-primary)]">
            <span>
              {t('dailyNavLedgerTitle')}{' '}
              <span className="num ml-1.5 font-normal text-xs text-[var(--text-tertiary)]">
                ({activePhase.navPoints.length} {tr(lang, '条记录', '條紀錄', 'records')})
              </span>
            </span>
            <ChevronDown
              size={16}
              className="text-[var(--text-tertiary)] transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="mt-4 max-h-[360px] overflow-y-auto border-t border-[var(--border-subtle)] pt-3">
            <table className="kh-table">
              <thead>
                <tr>
                  <th>{t('date')}</th>
                  <th className="text-right">{t('marketValue')}</th>
                  <th className="text-right">{t('latestUnitNav')}</th>
                  <th className="text-right">{t('dailyChange')}</th>
                </tr>
              </thead>
              <tbody>
                {[...activePhase.navPoints].reverse().map((pt, idx, arr) => {
                  const prev = arr[idx + 1];
                  const pct =
                    prev && prev.displayNav > 0 ? pt.displayNav / prev.displayNav - 1 : null;
                  return (
                    <tr key={pt.date}>
                      <td className="num text-xs text-[var(--text-secondary)]">{pt.date}</td>
                      <td className="num text-right text-xs font-semibold">
                        {fmtCurrency(pt.value)}
                      </td>
                      <td className="num text-right text-xs font-semibold">
                        {fmtNav(pt.displayNav)}
                      </td>
                      <td
                        className="num text-right text-xs"
                        style={{
                          color:
                            pct == null
                              ? 'var(--text-tertiary)'
                              : pct >= 0
                                ? 'var(--up)'
                                : 'var(--down)',
                        }}
                      >
                        {pct == null ? '-' : fmtSignedPct(pct)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </div>
  );
}
