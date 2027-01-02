import { useMemo } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import { ShieldCheck } from 'lucide-react';
import { EChartBox, getChartPalette } from './EChartBox';
import {
  buildFixedInterestTimeline,
  fmtCurrency,
  fmtCurrencyCompact,
  fmtCurrencyExact,
  type SegmentedInterestSummary,
} from '../core/finance';
import type { CashFlowItem, InterestRecord } from '../core/schema';
import type { I18nKey, Lang } from '../i18n/dict';
import { tr } from '../i18n/localize';

interface FixedIncomeVisualCardProps {
  fundFlow: CashFlowItem[];
  fixedRate: number;
  interestRecords: InterestRecord[];
  interestSummary: SegmentedInterestSummary;
  netPrincipal: number;
  asOfDate: string;
  theme: 'light' | 'dark';
  lang: Lang;
  t: (key: I18nKey) => string;
}

export function FixedIncomeVisualCard({
  fundFlow,
  fixedRate,
  interestRecords,
  interestSummary,
  netPrincipal,
  asOfDate,
  theme,
  lang,
  t,
}: FixedIncomeVisualCardProps) {
  const timeline = useMemo(
    () => buildFixedInterestTimeline(fundFlow, fixedRate, interestRecords, asOfDate, 12, 365),
    [fundFlow, fixedRate, interestRecords, asOfDate]
  );

  const dailyInterest = (netPrincipal * fixedRate) / 365;
  const monthlyInterest = (netPrincipal * fixedRate) / 12;
  const annualInterest = netPrincipal * fixedRate;
  const paidRatio =
    interestSummary.totalAccrued > 0
      ? Math.min(100, (interestSummary.totalPaid / interestSummary.totalAccrued) * 100)
      : 0;

  const forecastEndPoint = timeline.at(-1);

  const timelineOption: EChartsCoreOption = useMemo(() => {
    const pal = getChartPalette(theme);
    const dates = timeline.map((p) => p.date);
    const splitIdx = timeline.reduce((last, p, idx) => (!p.isForecast ? idx : last), -1);

    const brandColor = pal.brand;
    const greenColor = pal.up;
    const histAccrued = timeline.map((p, i) => (i <= splitIdx ? p.accrued : null));
    const forecastAccrued = timeline.map((p, i) => (i >= splitIdx ? p.accrued : null));
    const histPaid = timeline.map((p, i) => (i <= splitIdx ? p.paid : null));

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: pal.tooltipBg,
        borderColor: pal.tooltipBorder,
        borderWidth: 1,
        padding: [10, 14],
        extraCssText: 'border-radius: 10px; box-shadow: 0 8px 24px rgba(15,23,42,0.12);',
        textStyle: { color: pal.textStrong, fontFamily: 'DM Mono, monospace', fontSize: 12 },
        formatter: (params: Array<{ dataIndex: number }>) => {
          const idx = params[0]?.dataIndex ?? 0;
          const pt = timeline[idx];
          if (!pt) return '';
          const tag = pt.isForecast
            ? `<span style="color:${brandColor};font-weight:700;margin-left:6px">${t('forecast12mLabel')}</span>`
            : '';
          return [
            `<div style="font-weight:700;margin-bottom:5px">${pt.date}${tag}</div>`,
            `<div>${t('protectedPrincipal')}: <strong>${fmtCurrency(pt.principal)}</strong></div>`,
            `<div style="color:${brandColor}">${t('accruedInterest')}: <strong>${fmtCurrencyExact(pt.accrued)}</strong></div>`,
            !pt.isForecast
              ? `<div style="color:${greenColor}">${t('paidInterest')}: <strong>${fmtCurrencyExact(pt.paid)}</strong></div>`
              : '',
            !pt.isForecast
              ? pt.unpaid < 0
                ? `<div style="color:${greenColor}">${tr(lang, '已预付抵扣', '已預付抵扣', 'Prepaid Credit')}: <strong>${fmtCurrencyExact(Math.abs(pt.unpaid))}</strong></div>`
                : `<div>${t('unpaidInterest')}: <strong>${fmtCurrencyExact(pt.unpaid)}</strong></div>`
              : '',
          ]
            .filter(Boolean)
            .join('');
        },
      },
      legend: {
        bottom: 0,
        textStyle: { color: pal.text, fontSize: 11 },
        itemWidth: 14,
        itemHeight: 8,
      },
      grid: { left: 10, right: 16, top: 18, bottom: 40, containLabel: true },
      xAxis: {
        type: 'category',
        data: dates,
        boundaryGap: false,
        axisLine: { lineStyle: { color: pal.axisLine } },
        axisTick: { show: false },
        axisLabel: {
          color: pal.text,
          fontFamily: 'DM Mono, monospace',
          fontSize: 10.5,
          formatter: (v: string) => v.slice(2, 7),
        },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: pal.gridLine, type: 'dashed' } },
        axisLabel: {
          color: pal.text,
          fontFamily: 'DM Mono, monospace',
          fontSize: 10.5,
          formatter: (v: number) =>
            v >= 10000 ? `¥${(v / 10000).toFixed(1)}w` : `¥${(v / 1000).toFixed(0)}k`,
        },
      },
      series: [
        {
          name: t('accruedInterest'),
          type: 'line',
          data: histAccrued,
          smooth: 0.2,
          showSymbol: false,
          lineStyle: { width: 2.3, color: brandColor },
          itemStyle: { color: brandColor },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                {
                  offset: 0,
                  color:
                    theme === 'dark' ? 'rgba(91,147,245,0.22)' : 'rgba(26,75,140,0.14)',
                },
                { offset: 1, color: 'rgba(26,75,140,0.00)' },
              ],
            },
          },
        },
        {
          name: t('forecast12mLabel'),
          type: 'line',
          data: forecastAccrued,
          smooth: 0.2,
          showSymbol: false,
          lineStyle: { width: 1.8, type: 'dashed', color: brandColor },
          itemStyle: { color: brandColor },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                {
                  offset: 0,
                  color:
                    theme === 'dark' ? 'rgba(91,147,245,0.08)' : 'rgba(26,75,140,0.05)',
                },
                { offset: 1, color: 'rgba(26,75,140,0.00)' },
              ],
            },
          },
        },
        {
          name: t('paidInterest'),
          type: 'line',
          step: 'end',
          data: histPaid,
          showSymbol: false,
          lineStyle: { width: 2, color: greenColor },
          itemStyle: { color: greenColor },
        },
      ],
    };
  }, [lang, t, theme, timeline]);

  const rateCompareOption: EChartsCoreOption = useMemo(() => {
    const pal = getChartPalette(theme);
    const ratePct = Number((fixedRate * 100).toFixed(2));
    const labels =
      lang === 'en'
        ? ['Demand Deposit', 'Money Market', '10Y CGB Bond', '3Y Bank CD', 'Your Fixed Rate']
        : lang === 'zh-hant'
          ? ['銀行活期', '貨幣基金', '10年期國債', '銀行3年定存', '您的協議利率']
          : ['银行活期', '货币基金', '10年期国债', '银行3年定存', '您的协议利率'];
    const values = [0.15, 1.5, 1.75, 1.9, ratePct];

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: pal.tooltipBg,
        borderColor: pal.tooltipBorder,
        textStyle: { color: pal.textStrong, fontFamily: 'DM Mono, monospace', fontSize: 12 },
        formatter: (params: Array<{ name: string; value: number }>) =>
          `${params[0]?.name}: <strong>${Number(params[0]?.value ?? 0).toFixed(2)}%</strong>`,
      },
      grid: { left: 8, right: 54, top: 8, bottom: 8, containLabel: true },
      xAxis: {
        type: 'value',
        max: Math.ceil(Math.max(ratePct * 1.18, 6)),
        show: false,
      },
      yAxis: {
        type: 'category',
        data: labels,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: pal.text,
          fontSize: 11.5,
          fontWeight: 500,
        },
      },
      series: [
        {
          type: 'bar',
          barWidth: 12,
          data: values.map((val, idx) => ({
            value: val,
            itemStyle: {
              borderRadius: [0, 6, 6, 0],
              color:
                idx === values.length - 1
                  ? pal.brand
                  : theme === 'dark'
                    ? 'rgba(148, 163, 184, 0.24)'
                    : 'rgba(148, 163, 184, 0.34)',
            },
          })),
          label: {
            show: true,
            position: 'right',
            fontFamily: 'DM Mono, monospace',
            fontSize: 11,
            fontWeight: 600,
            color: pal.textStrong,
            formatter: (p: { value: number }) => `${Number(p.value).toFixed(2)}%`,
          },
        },
      ],
    };
  }, [fixedRate, lang, theme]);

  return (
    <section className="kh-card p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <ShieldCheck size={16} className="text-[var(--up)] shrink-0" />
            <h2 className="kh-section-title">{t('fixedIncomeChartTitle')}</h2>
            <span className="num rounded-[6px] bg-[var(--brand-soft)] px-2 py-0.5 text-[0.72rem] font-semibold text-[var(--brand)]">
              {t('protectedProtocolBadge')} · {(fixedRate * 100).toFixed(2)}%
            </span>
          </div>
          <p className="kh-section-sub">{t('fixedIncomeChartSub')}</p>
        </div>

        <span className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)]">
          {t('interestProgressMode')}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.35fr_0.95fr]">
        {/* 左：累计利息进度时间轴 */}
        <div className="flex flex-col">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-tertiary)]">
            <span>
              {t('snapshotLabel')}:{' '}
              <strong className="num font-semibold text-[var(--text-secondary)]">{asOfDate}</strong>
            </span>
            {forecastEndPoint && (
              <span>
                {t('forecast12mLabel')} ({forecastEndPoint.date.slice(0, 7)}):{' '}
                <strong className="num font-semibold text-[var(--brand)]">
                  {fmtCurrencyCompact(forecastEndPoint.accrued, lang)}
                </strong>
              </span>
            )}
          </div>
          {timeline.length > 0 ? (
            <EChartBox option={timelineOption} height={272} />
          ) : (
            <div className="py-12 text-center text-sm text-[var(--text-tertiary)]">
              {t('noData')}
            </div>
          )}
        </div>

        {/* 右：利率对比与收益节奏 */}
        <div className="flex flex-col justify-between gap-4 border-t border-[var(--border-subtle)] pt-5 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-6">
          <div>
            <div className="text-xs font-bold text-[var(--text-primary)]">
              {t('rateBenchmarkTitle')}
            </div>
            <div className="mt-0.5 text-[0.72rem] text-[var(--text-tertiary)]">
              {t('rateBenchmarkSub')}
            </div>
            <EChartBox option={rateCompareOption} height={148} className="mt-1" />
          </div>

          {/* 日 / 月 / 年固定收益节奏 */}
          <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] sm:grid-cols-3 sm:divide-y-0 sm:divide-x kh-squircle">
            <div className="px-3 py-2.5 sm:py-3 min-w-0">
              <div className="text-[0.68rem] text-[var(--text-tertiary)] leading-snug">{t('dailyEarning')}</div>
              <div className="num mt-0.5 text-[0.84rem] font-bold text-[var(--text-primary)]">
                {fmtCurrencyExact(dailyInterest)}
              </div>
            </div>
            <div className="px-3 py-2.5 sm:py-3 min-w-0">
              <div className="text-[0.68rem] text-[var(--text-tertiary)] leading-snug">
                {t('monthlyEarning')}
              </div>
              <div className="num mt-0.5 text-[0.84rem] font-bold text-[var(--brand)]">
                {fmtCurrency(monthlyInterest)}
              </div>
            </div>
            <div className="px-3 py-2.5 sm:py-3 min-w-0">
              <div className="text-[0.68rem] text-[var(--text-tertiary)] leading-snug">
                {t('annualEarning')}
              </div>
              <div className="num mt-0.5 text-[0.84rem] font-bold text-[var(--up)]">
                {fmtCurrencyCompact(annualInterest, lang)}
              </div>
            </div>
          </div>

          {/* 结息进度 */}
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                {interestSummary.unpaidBalance < 0
                  ? `${t('payoutProgressLabel')} (100% · ${tr(
                      lang,
                      `已预付抵扣 ${fmtCurrency(Math.abs(interestSummary.unpaidBalance))}`,
                      `已預付抵扣 ${fmtCurrency(Math.abs(interestSummary.unpaidBalance))}`,
                      `Prepaid ${fmtCurrency(Math.abs(interestSummary.unpaidBalance))}`
                    )})`
                  : `${t('payoutProgressLabel')} (${paidRatio.toFixed(1)}%)`}
              </span>
              <span className="num text-[0.72rem] text-[var(--text-tertiary)]">
                {fmtCurrency(interestSummary.totalPaid)} /{' '}
                {fmtCurrency(interestSummary.totalAccrued)}
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-3)]">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${paidRatio}%`,
                  background: 'var(--brand)',
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
