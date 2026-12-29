import { useEffect, useMemo, useState } from 'react';
import { PremiumNavChart, type NavChartPoint } from '../../components/PremiumNavChart';
import {
  buildInvestorPortfolioCurve,
  computeProductAnalytics,
  type ProductAnalytics,
} from '../../core/finance';
import { resolveDemoBenchmark } from '../../core/demoBenchmarks';
import type {
  BenchmarkSeries,
  InvestorV2,
  NavPoint,
  ProductV2,
  ProfitRecord,
} from '../../core/schema';
import type { I18nKey, Lang } from '../../i18n/dict';
import { localizePlatformName, localizeProductName } from '../../i18n/localize';

interface NavComparisonCardProps {
  investor: InvestorV2;
  products: ProductV2[];
  profitRecords: ProfitRecord[];
  benchmarks: BenchmarkSeries;
  theme: 'light' | 'dark';
  lang: Lang;
  t: (key: I18nKey) => string;
}

export function resolveProductBenchmark(
  product: ProductV2,
  allProducts: ProductV2[],
  benchmarks: BenchmarkSeries,
  t: (key: I18nKey) => string
): { data: NavPoint[]; label: string; detail?: string; exactOnly: boolean } {
  if (product.benchmarkId === 'cta') {
    return { data: benchmarks.cta, label: t('benchmarkCta'), exactOnly: true };
  }
  if (product.benchmarkId === 'citicComposite') {
    return {
      data: benchmarks.citicComposite,
      label: t('benchmarkCiticComposite'),
      detail: t('benchmarkCiticCompositeDetail'),
      exactOnly: false,
    };
  }
  if (product.benchmarkId === 'zhongtaiComposite') {
    return {
      data: benchmarks.zhongtaiComposite,
      label: t('benchmarkZhongtaiComposite'),
      detail: t('benchmarkZhongtaiCompositeDetail'),
      exactOnly: false,
    };
  }
  if (product.benchmarkId === 'hs300') {
    const hs300 = allProducts.find((p) => p.id === 'NINE-01');
    return { data: hs300 ? hs300.valueHistory : [], label: t('benchmarkHs300'), exactOnly: false };
  }
  if (product.benchmarkId === 'csi1000') {
    return { data: benchmarks.csi1000, label: t('benchmarkCsi1000'), exactOnly: false };
  }
  return { data: [], label: '', exactOnly: false };
}

export function alignBenchmarkValue(
  sortedBench: NavPoint[],
  exactMap: Map<string, number>,
  date: string,
  exactOnly: boolean
): number | null {
  if (sortedBench.length === 0) return null;
  if (exactOnly) return exactMap.get(date) ?? null;
  if (date < sortedBench[0].date) return null;
  let val: number | null = null;
  for (const b of sortedBench) {
    if (b.date > date) break;
    val = b.value;
  }
  return val;
}

export function NavComparisonCard({
  investor,
  products,
  profitRecords,
  benchmarks,
  theme,
  lang,
  t,
}: NavComparisonCardProps) {
  const isDemo = investor.demo;

  const heldProducts = useMemo(() => {
    const heldIds = new Set(investor.positionLots.map((l) => l.productId));
    const statusRank = (s?: string) => (s === 'closed' ? 1 : s === 'winding_down' ? 2 : 0);
    const preferredOrder = (id: string) =>
      id === 'P-ZHONGTAI-INDEX' ? 0 : id === 'NEW-1776613360355' ? 1 : 2;
    return products
      .filter((p) => heldIds.has(p.id) && !p.excludeFromRiskTotal && p.valueHistory.length > 0)
      .sort((a, b) => {
        const sr = statusRank(a.status) - statusRank(b.status);
        if (sr !== 0) return sr;
        return preferredOrder(a.id) - preferredOrder(b.id);
      });
  }, [investor, products]);

  const latestPhaseIdFor = (prod?: ProductV2 | null) => {
    if (!prod || !prod.phases || prod.phases.length === 0) return 'all';
    const sorted = [...prod.phases].sort((a, b) =>
      (b.startDate || '').localeCompare(a.startDate || '')
    );
    return sorted[0]?.id || 'all';
  };

  const selectableOptions = useMemo(() => {
    if (isDemo) {
      const sortedDemo = [...heldProducts].sort((a, b) => a.id.localeCompare(b.id));
      return [
        { id: '__portfolio__', label: t('nineGridPortfolio') },
        ...sortedDemo.map((p) => ({
          id: p.id,
          label: `${localizeProductName(p.name, lang)}${p.platform ? ` · ${localizePlatformName(p.platform, lang)}` : ''}`,
        })),
      ];
    }
    return heldProducts.map((p) => {
      const suffix =
        p.status === 'closed'
          ? ` (${t('statusClosed')})`
          : p.status === 'winding_down'
            ? ` (${t('statusWindingDown')})`
            : '';
      return {
        id: p.id,
        label: `${p.platform ? `${localizePlatformName(p.platform, lang)} · ` : ''}${localizeProductName(p.name, lang)}${suffix}`,
      };
    });
  }, [heldProducts, isDemo, lang, t]);

  const defaultSelectedId = isDemo ? '__portfolio__' : heldProducts[0]?.id || '';
  const [selectedId, setSelectedId] = useState<string>(defaultSelectedId);
  const [selectedPhaseId, setSelectedPhaseId] = useState<string>(() =>
    isDemo ? 'all' : latestPhaseIdFor(heldProducts[0])
  );

  useEffect(() => {
    if (isDemo) {
      const validDemo =
        selectedId === '__portfolio__' || heldProducts.some((p) => p.id === selectedId);
      if (!validDemo) {
        setSelectedId('__portfolio__');
        setSelectedPhaseId('all');
      }
      return;
    }
    const stillValid = heldProducts.some((p) => p.id === selectedId);
    if (!stillValid) {
      const first = heldProducts[0] || null;
      setSelectedId(first?.id || '');
      setSelectedPhaseId(latestPhaseIdFor(first));
    }
  }, [investor.id, isDemo, heldProducts, selectedId]);

  const activeProduct =
    selectedId === '__portfolio__'
      ? null
      : heldProducts.find((p) => p.id === selectedId) || (isDemo ? null : heldProducts[0] || null);
  const phases = activeProduct?.phases || [];

  const { points, accountLabel, benchLabel, benchDetail } = useMemo(() => {
    let rawSeries: Array<{
      date: string;
      primary: number;
      notional?: number | null;
    }> = [];
    let benchData: NavPoint[] = [];
    let benchName = t('benchmarkCsi1000');
    let benchDetailText: string | undefined;
    let exactOnly = false;
    let label = isDemo ? t('nineGridPortfolio') : t('portfolioCurve');

    if (selectedId === '__portfolio__' || !activeProduct) {
      rawSeries = buildInvestorPortfolioCurve(investor, products, profitRecords).map((pt) => ({
        date: pt.date,
        primary: pt.value,
      }));
      if (isDemo) {
        const hs300 = products.find((p) => p.id === 'NINE-01');
        benchData = hs300 ? hs300.valueHistory : [];
        benchName = t('benchmarkHs300');
      } else {
        benchData = benchmarks.csi1000;
        benchName = t('benchmarkCsi1000');
      }
    } else {
      const pa: ProductAnalytics = computeProductAnalytics(activeProduct, profitRecords);
      label = localizeProductName(activeProduct.name, lang);
      const notionalMap = new Map(
        (activeProduct.notionalNavHistory || []).map((n) => [n.date, n.value])
      );
      let pts = pa.navSeries.map((pt) => ({
        date: pt.date,
        primary: pt.displayNav,
        notional: notionalMap.get(pt.date) ?? null,
      }));

      if (selectedPhaseId !== 'all') {
        const phase = activeProduct.phases.find((ph) => ph.id === selectedPhaseId);
        if (phase) {
          pts = pts.filter((p) => {
            if (phase.startDate && p.date < phase.startDate) return false;
            if (phase.endDate && p.date > phase.endDate) return false;
            return true;
          });
        }
      }
      rawSeries = pts;
      const resolved = activeProduct.demo
        ? resolveDemoBenchmark(activeProduct, products, 'nineGridEqual', lang)
        : resolveProductBenchmark(activeProduct, products, benchmarks, t);
      benchData = resolved.data;
      benchName = resolved.label;
      benchDetailText = resolved.detail;
      exactOnly = resolved.exactOnly;
    }

    const sortedBench = [...benchData].sort((a, b) => a.date.localeCompare(b.date));
    const exactMap = new Map(sortedBench.map((b) => [b.date, b.value]));

    const built: NavChartPoint[] = rawSeries.map((pt) => ({
      date: pt.date,
      primary: pt.primary,
      notional: pt.notional ?? null,
      cumulative: null,
      benchmark: alignBenchmarkValue(sortedBench, exactMap, pt.date, exactOnly),
    }));

    // 若严格对齐模式下大部分日期都有基准，则仅保留共同日期防止首段空缺；否则全量保留并连接
    const matched = built.filter((p) => p.benchmark !== null);
    const finalPts =
      sortedBench.length > 0 && matched.length >= 2 && exactOnly ? matched : built;

    return {
      points: finalPts,
      accountLabel: label,
      benchLabel: benchName,
      benchDetail: benchDetailText,
    };
  }, [activeProduct, benchmarks, investor, isDemo, lang, products, profitRecords, selectedId, selectedPhaseId, t]);

  const phaseLabel = (ph: { label: string; labelHant?: string; labelEn?: string }) =>
    lang === 'en' ? ph.labelEn || ph.label : lang === 'zh-hant' ? ph.labelHant || ph.label : ph.label;

  return (
    <section className="kh-card p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="kh-section-title">{t('navCompareTitle')}</h2>
          <p className="kh-section-sub">{t('navCompareSub')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {selectableOptions.length > 1 && (
            <select
              className="kh-input h-8 text-xs w-full sm:w-auto sm:min-w-[160px] max-w-full"
              value={activeProduct?.id || selectedId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedId(nextId);
                const nextProd = heldProducts.find((p) => p.id === nextId);
                setSelectedPhaseId(latestPhaseIdFor(nextProd));
              }}
            >
              {selectableOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          {phases.length > 0 && (
            <select
              className="kh-input h-8 text-xs w-full sm:w-auto sm:min-w-[160px] max-w-full"
              value={selectedPhaseId}
              onChange={(e) => setSelectedPhaseId(e.target.value)}
            >
              <option value="all">{t('allPhases')}</option>
              {phases.map((ph) => (
                <option key={ph.id} value={ph.id}>
                  {phaseLabel(ph)}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <PremiumNavChart
        key={`${selectedId}-${selectedPhaseId}`}
        points={points}
        primaryLabel={accountLabel}
        benchmarkLabel={benchLabel}
        benchmarkDetail={benchDetail}
        excessLabel={t('excessReturn')}
        navModeLabel={t('navViewMode')}
        maxDrawdownLabel={t('maxDrawdown')}
        theme={theme}
        lang={lang}
        height={320}
        showRangePills
        showZoom
      />
    </section>
  );
}
