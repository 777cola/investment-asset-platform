import { useMemo, useState } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import { EChartBox, echarts, getChartPalette } from './EChartBox';
import { fmtNav, fmtPct, fmtSignedPct } from '../core/finance';
import type { Lang } from '../i18n/dict';
import { tr } from '../i18n/localize';

export interface NavChartPoint {
  date: string;
  primary: number;
  /** 期货账户去杠杆名义本金净值（存在时超额收益默认按名义口径与 1x 无杠杆基准对比） */
  notional?: number | null;
  benchmark?: number | null;
  cumulative?: number | null;
}

export interface PremiumNavChartProps {
  points: NavChartPoint[];
  primaryLabel: string;
  benchmarkLabel?: string;
  /** 基准详细成分说明（鼠标悬停于基准名称或图表提示框时展示） */
  benchmarkDetail?: string;
  cumulativeLabel?: string;
  excessLabel?: string;
  navModeLabel?: string;
  maxDrawdownLabel?: string;
  theme: 'light' | 'dark';
  lang?: Lang;
  primaryColor?: string;
  height?: number;
  compact?: boolean;
  showRangePills?: boolean;
  showZoom?: boolean;
}

type RangeKey = '1M' | '3M' | '6M' | '1Y' | 'ALL';

const RANGE_DAYS: Record<Exclude<RangeKey, 'ALL'>, number> = {
  '1M': 31,
  '3M': 93,
  '6M': 186,
  '1Y': 366,
};

function subtractDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d) - days * 86_400_000);
  return dt.toISOString().slice(0, 10);
}

function formatAxisDate(date: string, spanDays: number): string {
  if (spanDays > 360) return date.slice(2, 7).replace('-', '/');
  return date.slice(5).replace('-', '/');
}

function computeSeriesDrawdown(values: number[]): number {
  let peak = 0;
  let maxDd = 0;
  for (const v of values) {
    if (v > peak) peak = v;
    if (peak > 0) {
      const dd = (peak - v) / peak;
      if (dd > maxDd) maxDd = dd;
    }
  }
  return maxDd;
}

/** 计算整齐对称的 Y 轴边界，避免顶部出现 1.56 这类挤压非整刻度 */
function computeNiceBounds(minVal: number, maxVal: number): { min: number; max: number; interval: number } {
  const rawSpan = Math.max(1e-4, maxVal - minVal);
  const targetStep = rawSpan / 4.5;
  const mag = Math.pow(10, Math.floor(Math.log10(targetStep)));
  const norm = targetStep / mag;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const interval = Number((niceNorm * mag).toPrecision(6));
  const min = Number((Math.floor((minVal - rawSpan * 0.06) / interval) * interval).toFixed(4));
  const max = Number((Math.ceil((maxVal + rawSpan * 0.08) / interval) * interval).toFixed(4));
  return { min, max, interval };
}

export function PremiumNavChart({
  points,
  primaryLabel,
  benchmarkLabel,
  benchmarkDetail,
  cumulativeLabel,
  excessLabel = '超额收益',
  navModeLabel = '净值曲线',
  maxDrawdownLabel = '最大回撤',
  theme,
  lang = 'zh',
  primaryColor,
  height = 300,
  compact = false,
  showRangePills = true,
  showZoom = false,
}: PremiumNavChartProps) {
  const [range, setRange] = useState<RangeKey>('ALL');
  const [mode, setMode] = useState<'nav' | 'excess'>('nav');
  const resolvedPrimary = primaryColor || (theme === 'dark' ? '#5b93f5' : '#1a4b8c');

  const availableRanges = useMemo<RangeKey[]>(() => {
    if (!showRangePills || points.length < 15) return [];
    const first = points[0].date;
    const last = points[points.length - 1].date;
    const totalDays = Math.round((Date.parse(last) - Date.parse(first)) / 86_400_000);
    const list: RangeKey[] = [];
    if (totalDays > 40) list.push('1M');
    if (totalDays > 105) list.push('3M');
    if (totalDays > 200) list.push('6M');
    if (totalDays > 380) list.push('1Y');
    if (list.length > 0) list.push('ALL');
    return list;
  }, [points, showRangePills]);

  const prepared = useMemo(() => {
    if (points.length === 0) {
      return {
        dates: [] as string[],
        primaryRel: [] as number[],
        benchRel: [] as Array<number | null>,
        cumRel: [] as Array<number | null>,
        excessPct: [] as Array<number | null>,
        hasBench: false,
        hasCum: false,
        hasNotional: false,
        spanDays: 0,
        stats: null as null | {
          lastNav: number;
          primaryRet: number;
          benchRet: number | null;
          alpha: number | null;
          alphaByNotional: boolean;
          maxDd: number;
        },
      };
    }

    const lastDate = points[points.length - 1].date;
    const activeRange = availableRanges.includes(range) ? range : 'ALL';
    const sliced =
      activeRange === 'ALL'
        ? points
        : points.filter((p) => p.date >= subtractDaysIso(lastDate, RANGE_DAYS[activeRange]));
    const rawPts = sliced.length >= 2 ? sliced : points;

    const notionalOnlyPts = rawPts.filter((p) => p.notional != null && p.notional > 0);
    const hasNotional = notionalOnlyPts.length >= 2;
    // 存在名义本金净值时仅保留名义去杠杆净值曲线，不再展示保证金杠杆曲线
    const useNotionalSeries = hasNotional;
    const usePts = useNotionalSeries ? notionalOnlyPts : rawPts;

    const pBase = useNotionalSeries ? usePts[0].notional || 1 : usePts[0].primary || 1;
    const firstBench =
      usePts.find((p) => p.benchmark != null && p.benchmark > 0)?.benchmark ?? null;
    const hasBench = firstBench !== null && Boolean(benchmarkLabel);
    const firstCum =
      !useNotionalSeries
        ? (usePts.find((p) => p.cumulative != null && p.cumulative > 0)?.cumulative ?? null)
        : null;
    const hasCum =
      firstCum !== null &&
      Boolean(cumulativeLabel) &&
      usePts.some((p) => p.cumulative != null && Math.abs(p.cumulative - p.primary) > 1e-4);

    const dates = usePts.map((p) => p.date);
    const primaryRel = usePts.map((p) =>
      Number(((useNotionalSeries ? p.notional! : p.primary) / pBase).toFixed(4))
    );
    const benchRel = hasBench
      ? usePts.map((p) =>
          p.benchmark != null && firstBench
            ? Number((p.benchmark / firstBench).toFixed(4))
            : null
        )
      : [];
    const cumRel = hasCum
      ? usePts.map((p) => (p.cumulative != null ? Number((p.cumulative / pBase).toFixed(4)) : null))
      : [];

    // 存在名义净值时，超额 Alpha 始终按名义去杠杆口径与 1x 基准对比核算
    let alpha: number | null = null;
    let alphaBenchRet: number | null = null;
    const alphaByNotional = hasNotional && hasBench;
    let excessPct: Array<number | null> = [];
    if (hasBench) {
      if (hasNotional) {
        const nBase = notionalOnlyPts[0].notional || 1;
        const nFirstBench =
          notionalOnlyPts.find((p) => p.benchmark != null && p.benchmark > 0)?.benchmark ?? null;
        if (nFirstBench) {
          const nLast = (notionalOnlyPts[notionalOnlyPts.length - 1].notional || nBase) / nBase;
          const bLastRaw =
            [...notionalOnlyPts].reverse().find((p) => p.benchmark != null && p.benchmark > 0)
              ?.benchmark ?? null;
          if (bLastRaw !== null) {
            alphaBenchRet = bLastRaw / nFirstBench - 1;
            alpha = nLast - 1 - alphaBenchRet;
          }
        }
      }
      excessPct = primaryRel.map((v, i) => {
        const b = benchRel[i];
        return b != null ? Number(((v - b) * 100).toFixed(2)) : null;
      });
    }

    const lastNav = primaryRel[primaryRel.length - 1];
    const lastBench = hasBench ? ([...benchRel].reverse().find((v) => v != null) ?? null) : null;
    const primaryRet = lastNav - 1;
    const benchRet = lastBench !== null ? lastBench - 1 : alphaBenchRet;
    if (alpha === null && benchRet !== null) {
      alpha = primaryRet - benchRet;
    }
    const maxDd = computeSeriesDrawdown(primaryRel);
    const spanDays = Math.max(
      1,
      Math.round((Date.parse(dates[dates.length - 1]) - Date.parse(dates[0])) / 86_400_000)
    );

    return {
      dates,
      primaryRel,
      benchRel,
      cumRel,
      excessPct,
      hasBench,
      hasCum,
      hasNotional,
      spanDays,
      stats: { lastNav, primaryRet, benchRet, alpha, alphaByNotional, maxDd },
    };
  }, [availableRanges, benchmarkLabel, cumulativeLabel, points, range]);

  const effectiveMode = prepared.hasBench ? mode : 'nav';

  const option: EChartsCoreOption = useMemo(() => {
    const pal = getChartPalette(theme);
    const { dates, primaryRel, benchRel, cumRel, excessPct, hasBench, hasCum, spanDays } = prepared;
    if (dates.length === 0) return {};

    const enableZoom = showZoom && dates.length > 45;
    const bottomPad = enableZoom ? 54 : compact ? 28 : 34;

    const zoomConfig = enableZoom
      ? [
          { type: 'inside', start: 0, end: 100 },
          {
            type: 'slider',
            height: 18,
            bottom: 6,
            borderColor: 'transparent',
            borderRadius: 6,
            backgroundColor: pal.zoomBg,
            fillerColor: pal.zoomFiller,
            dataBackground: {
              lineStyle: { color: resolvedPrimary, opacity: 0.35, width: 1 },
              areaStyle: { color: resolvedPrimary, opacity: 0.07 },
            },
            selectedDataBackground: {
              lineStyle: { color: resolvedPrimary, opacity: 0.72, width: 1.2 },
              areaStyle: { color: resolvedPrimary, opacity: 0.13 },
            },
            handleStyle: { color: pal.surface, borderColor: resolvedPrimary, borderWidth: 1.5 },
            moveHandleStyle: { color: resolvedPrimary, opacity: 0.4 },
            textStyle: { color: pal.text, fontFamily: 'DM Mono, monospace', fontSize: 10 },
          },
        ]
      : undefined;

    if (effectiveMode === 'excess' && hasBench) {
      const numericExcess = excessPct.filter((v): v is number => v !== null);
      const rawMin = numericExcess.length ? Math.min(0, ...numericExcess) : -1;
      const rawMax = numericExcess.length ? Math.max(0, ...numericExcess) : 1;
      const bounds = computeNiceBounds(rawMin, rawMax);
      const zeroStop = Math.max(
        0.001,
        Math.min(0.999, bounds.max / Math.max(1e-6, bounds.max - bounds.min))
      );

      // 零轴精准双色渐变（无 visualMap，彻底规避 ECharts coord 报错且过渡更平滑）
      const lineGrad = new echarts.graphic.LinearGradient(0, 0, 0, 1, [
        { offset: 0, color: pal.up },
        { offset: zeroStop, color: pal.up },
        { offset: Math.min(1, zeroStop + 0.0005), color: pal.down },
        { offset: 1, color: pal.down },
      ]);

      const areaGrad = new echarts.graphic.LinearGradient(0, 0, 0, 1, [
        { offset: 0, color: pal.upRgbaStrong },
        { offset: zeroStop, color: pal.upRgbaSoft },
        { offset: Math.min(1, zeroStop + 0.0005), color: pal.downRgbaSoft },
        { offset: 1, color: pal.downRgbaStrong },
      ]);

      const lastExcess = [...numericExcess].at(-1) ?? 0;
      const dotColor = lastExcess >= 0 ? pal.up : pal.down;

      return {
        backgroundColor: 'transparent',
        animationDuration: 400,
        animationEasing: 'cubicOut',
        tooltip: {
          trigger: 'axis',
          backgroundColor: pal.tooltipBg,
          borderColor: pal.tooltipBorder,
          borderWidth: 1,
          padding: [10, 14],
          extraCssText:
            'border-radius: 12px; box-shadow: 0 10px 30px rgba(15,23,42,0.14); backdrop-filter: blur(12px); max-width: min(300px, calc(100vw - 24px)); white-space: normal;',
          axisPointer: {
            type: 'line',
            lineStyle: { color: pal.axisLine, width: 1, type: 'dashed' },
          },
          formatter: (params: Array<{ axisValue: string; dataIndex: number }>) => {
            if (!Array.isArray(params) || !params[0]) return '';
            const idx = params[0].dataIndex;
            const d = params[0].axisValue;
            const ex = excessPct[idx];
            const pv = primaryRel[idx];
            const bv = benchRel[idx];
            if (ex == null) return '';
            const color = ex >= 0 ? pal.up : pal.down;
            const sign = ex >= 0 ? '+' : '';
            const displaySeriesName = prepared.hasNotional
              ? `${primaryLabel}(${tr(lang, '名义去杠杆', '名義去槓桿', 'Notional')})`
              : primaryLabel;
            const benchDetailHtml = benchmarkDetail
              ? `<div style="margin-top:4px;font-size:10.5px;color:${pal.text};line-height:1.4">${benchmarkLabel}: ${benchmarkDetail}</div>`
              : '';
            return `
              <div style="min-width:196px;font-family:var(--font-sans)">
                <div style="font-family:DM Mono,monospace;font-size:11px;color:${pal.text};margin-bottom:6px">${d}</div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:16px">
                  <span style="font-size:12px;color:${pal.textStrong};font-weight:600">${excessLabel}${prepared.hasNotional ? `(${tr(lang, '名义', '名義', 'Notional')})` : ''}</span>
                  <span style="font-family:DM Mono,monospace;font-size:13px;font-weight:700;color:${color}">${sign}${ex.toFixed(2)}%</span>
                </div>
                <div style="margin-top:6px;padding-top:6px;border-top:1px solid ${pal.gridLine};display:flex;justify-content:space-between;gap:12px;font-family:DM Mono,monospace;font-size:11px;color:${pal.text}">
                  <span>${displaySeriesName}: ${pv.toFixed(4)}</span>
                  ${bv != null ? `<span>${benchmarkLabel}: ${bv.toFixed(4)}</span>` : ''}
                </div>
                ${benchDetailHtml}
              </div>`;
          },
        },
        grid: { left: 10, right: 16, top: 20, bottom: bottomPad, containLabel: true },
        xAxis: {
          type: 'category',
          boundaryGap: false,
          data: dates,
          axisLine: { lineStyle: { color: pal.axisLine } },
          axisTick: { show: false },
          axisLabel: {
            color: pal.text,
            fontFamily: 'DM Mono, monospace',
            fontSize: 10.5,
            margin: 10,
            formatter: (v: string) => formatAxisDate(v, spanDays),
          },
        },
        yAxis: {
          type: 'value',
          min: bounds.min,
          max: bounds.max,
          interval: bounds.interval,
          axisLine: { show: false },
          axisTick: { show: false },
          splitLine: { lineStyle: { color: pal.gridLine, type: 'dashed' } },
          axisLabel: {
            color: pal.text,
            fontFamily: 'DM Mono, monospace',
            fontSize: 10.5,
            formatter: (v: number) => `${v > 0 ? '+' : ''}${Number(v.toFixed(1))}%`,
          },
        },
        ...(zoomConfig ? { dataZoom: zoomConfig } : {}),
        series: [
          {
            name: excessLabel,
            type: 'line',
            data: excessPct,
            showSymbol: false,
            symbol: 'circle',
            symbolSize: 7,
            smooth: 0.22,
            connectNulls: true,
            lineStyle: { width: 2.3, color: lineGrad, cap: 'round' },
            itemStyle: { color: dotColor, borderColor: pal.surface, borderWidth: 2 },
            areaStyle: { origin: 0, color: areaGrad },
            markLine: {
              silent: true,
              symbol: 'none',
              label: {
                show: true,
                position: 'insideEndTop',
                formatter: '0%',
                color: pal.text,
                fontFamily: 'DM Mono, monospace',
                fontSize: 10,
              },
              lineStyle: { color: pal.baseline, type: 'dashed', width: 1.2 },
              data: [{ yAxis: 0 }],
            },
          },
        ],
      };
    }

    // 单位净值同轴对比视图
    const allNumeric: number[] = [...primaryRel];
    if (hasBench) {
      for (const v of benchRel) if (v != null) allNumeric.push(v);
    }
    if (hasCum) {
      for (const v of cumRel) if (v != null) allNumeric.push(v);
    }
    const bounds = computeNiceBounds(Math.min(1, ...allNumeric), Math.max(1, ...allNumeric));

    // 手动计算最高/最低点索引，并对贴近左右边缘的标签自动内缩对齐，杜绝遮挡坐标轴
    let maxIdx = 0;
    let minIdx = 0;
    for (let i = 1; i < primaryRel.length; i++) {
      if (primaryRel[i] > primaryRel[maxIdx]) maxIdx = i;
      if (primaryRel[i] < primaryRel[minIdx]) minIdx = i;
    }
    const edgeAlign = (idx: number): { align: 'left' | 'center' | 'right'; offsetX: number } => {
      const ratio = dates.length > 1 ? idx / (dates.length - 1) : 0.5;
      if (ratio < 0.1) return { align: 'left', offsetX: 8 };
      if (ratio > 0.9) return { align: 'right', offsetX: -8 };
      return { align: 'center', offsetX: 0 };
    };
    const maxPos = edgeAlign(maxIdx);
    const minPos = edgeAlign(minIdx);

    const areaGrad = new echarts.graphic.LinearGradient(0, 0, 0, 1, [
      { offset: 0, color: `${resolvedPrimary}2a` },
      { offset: 0.72, color: `${resolvedPrimary}08` },
      { offset: 1, color: `${resolvedPrimary}00` },
    ]);

    const series: EChartsCoreOption[] = [
      {
        name: primaryLabel,
        type: 'line',
        data: primaryRel,
        showSymbol: false,
        symbol: 'circle',
        symbolSize: 7,
        smooth: 0.22,
        z: 4,
        lineStyle: { width: 2.3, color: resolvedPrimary, cap: 'round', join: 'round' },
        itemStyle: {
          color: resolvedPrimary,
          borderColor: pal.surface,
          borderWidth: 2,
        },
        areaStyle: { color: areaGrad },
        markLine: {
          silent: true,
          symbol: 'none',
          label: {
            show: true,
            position: 'insideEndTop',
            formatter: '1.000',
            color: pal.text,
            fontFamily: 'DM Mono, monospace',
            fontSize: 10,
          },
          lineStyle: { color: pal.baseline, type: 'dotted', width: 1.2 },
          data: [{ yAxis: 1 }],
        },
        ...(!compact && dates.length >= 6 && maxIdx !== minIdx
          ? {
              markPoint: {
                symbol: 'circle',
                symbolSize: 7,
                data: [
                  {
                    coord: [maxIdx, primaryRel[maxIdx]],
                    value: primaryRel[maxIdx],
                    itemStyle: { color: resolvedPrimary, borderColor: pal.surface, borderWidth: 2 },
                    label: {
                      show: true,
                      position: 'top',
                      distance: 6,
                      align: maxPos.align,
                      offset: [maxPos.offsetX, 0],
                      fontFamily: 'DM Mono, monospace',
                      fontSize: 10,
                      fontWeight: 600,
                      padding: [2, 6],
                      borderRadius: 6,
                      backgroundColor: pal.tooltipBg,
                      borderColor: pal.tooltipBorder,
                      borderWidth: 1,
                      color: pal.textStrong,
                      formatter: () => primaryRel[maxIdx].toFixed(3),
                    },
                  },
                  {
                    coord: [minIdx, primaryRel[minIdx]],
                    value: primaryRel[minIdx],
                    itemStyle: { color: resolvedPrimary, borderColor: pal.surface, borderWidth: 2 },
                    label: {
                      show: true,
                      position: 'bottom',
                      distance: 6,
                      align: minPos.align,
                      offset: [minPos.offsetX, 0],
                      fontFamily: 'DM Mono, monospace',
                      fontSize: 10,
                      fontWeight: 600,
                      padding: [2, 6],
                      borderRadius: 6,
                      backgroundColor: pal.tooltipBg,
                      borderColor: pal.tooltipBorder,
                      borderWidth: 1,
                      color: pal.textStrong,
                      formatter: () => primaryRel[minIdx].toFixed(3),
                    },
                  },
                ],
              },
            }
          : {}),
      },
    ];

    if (hasBench) {
      series.push({
        name: benchmarkLabel,
        type: 'line',
        data: benchRel,
        showSymbol: false,
        symbol: 'circle',
        symbolSize: 6,
        smooth: 0.22,
        connectNulls: true,
        z: 3,
        lineStyle: { width: 1.7, color: pal.bench, type: [5, 4] },
        itemStyle: {
          color: pal.bench,
          borderColor: pal.surface,
          borderWidth: 2,
        },
      });
    }

    if (hasCum) {
      series.push({
        name: cumulativeLabel,
        type: 'line',
        data: cumRel,
        showSymbol: false,
        symbol: 'circle',
        symbolSize: 6,
        smooth: 0.22,
        connectNulls: true,
        z: 2,
        lineStyle: { width: 1.8, color: '#10b981', type: [3, 3] },
        itemStyle: {
          color: '#10b981',
          borderColor: pal.surface,
          borderWidth: 2,
        },
      });
    }

    return {
      backgroundColor: 'transparent',
      animationDuration: 420,
      animationEasing: 'cubicOut',
      tooltip: {
        trigger: 'axis',
        backgroundColor: pal.tooltipBg,
        borderColor: pal.tooltipBorder,
        borderWidth: 1,
        padding: [10, 14],
        extraCssText:
          'border-radius: 12px; box-shadow: 0 10px 30px rgba(15,23,42,0.14); backdrop-filter: blur(12px);',
        axisPointer: {
          type: 'line',
          lineStyle: { color: pal.axisLine, width: 1, type: 'dashed' },
        },
        formatter: (
          params: Array<{
            seriesName: string;
            value: number | null;
            color: string;
            axisValue: string;
            dataIndex: number;
          }>
        ) => {
          if (!Array.isArray(params) || params.length === 0) return '';
          const idx = params[0].dataIndex;
          const header = `<div style="font-family:DM Mono,monospace;font-size:11px;color:${pal.text};margin-bottom:6px">${params[0].axisValue}</div>`;
          const rows = params
            .filter((p) => p.value != null)
            .map((p) => {
              const v = Number(p.value);
              const pct = (v - 1) * 100;
              const pctColor = pct >= 0 ? pal.up : pal.down;
              const sign = pct >= 0 ? '+' : '';
              return `<div style="display:flex;justify-content:space-between;align-items:center;gap:18px;margin-top:3px;font-size:12px">
                <span style="display:inline-flex;align-items:center;gap:6px;color:${pal.textStrong}">
                  <span style="width:8px;height:8px;border-radius:999px;background:${p.color};display:inline-block"></span>
                  ${p.seriesName}
                </span>
                <span style="font-family:DM Mono,monospace;font-weight:700;color:${pal.textStrong}">
                  ${v.toFixed(4)}
                  <span style="margin-left:6px;font-size:11px;color:${pctColor}">${sign}${pct.toFixed(2)}%</span>
                </span>
              </div>`;
            })
            .join('');

          let alphaHtml = '';
          if (hasBench && benchRel[idx] != null) {
            const diff = (primaryRel[idx] - (benchRel[idx] as number)) * 100;
            const sign = diff >= 0 ? '+' : '';
            const aColor = diff >= 0 ? pal.up : pal.down;
            alphaHtml = `<div style="margin-top:7px;padding-top:6px;border-top:1px solid ${pal.gridLine};display:flex;justify-content:space-between;align-items:center;font-size:11.5px">
              <span style="color:${pal.text}">${excessLabel}</span>
              <strong style="font-family:DM Mono,monospace;color:${aColor}">${sign}${diff.toFixed(2)}%</strong>
            </div>`;
          }
          const detailNoteHtml =
            hasBench && benchmarkDetail
              ? `<div style="margin-top:5px;font-size:10.5px;color:${pal.text};line-height:1.4">${benchmarkLabel}: ${benchmarkDetail}</div>`
              : '';
          return `<div style="min-width:196px;font-family:var(--font-sans)">${header}${rows}${alphaHtml}${detailNoteHtml}</div>`;
        },
      },
      grid: { left: 10, right: 16, top: 22, bottom: bottomPad, containLabel: true },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: dates,
        axisLine: { lineStyle: { color: pal.axisLine } },
        axisTick: { show: false },
        axisLabel: {
          color: pal.text,
          fontFamily: 'DM Mono, monospace',
          fontSize: 10.5,
          margin: 10,
          formatter: (v: string) => formatAxisDate(v, spanDays),
        },
      },
      yAxis: {
        type: 'value',
        min: bounds.min,
        max: bounds.max,
        interval: bounds.interval,
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: pal.gridLine, type: 'dashed' } },
        axisLabel: {
          color: pal.text,
          fontFamily: 'DM Mono, monospace',
          fontSize: 10.5,
          formatter: (v: number) => v.toFixed(2),
        },
      },
      ...(zoomConfig ? { dataZoom: zoomConfig } : {}),
      series,
    };
  }, [
    benchmarkDetail,
    benchmarkLabel,
    compact,
    cumulativeLabel,
    effectiveMode,
    excessLabel,
    lang,
    prepared,
    resolvedPrimary,
    primaryLabel,
    showZoom,
    theme,
  ]);

  if (!prepared.stats) {
    return (
      <div className="py-10 text-center text-sm text-[var(--text-tertiary)]">
        {tr(lang, '暂无净值数据', '暫無淨值資料', 'No NAV data available')}
      </div>
    );
  }

  const { stats, hasBench, hasCum, hasNotional } = prepared;
  const benchStroke = theme === 'dark' ? '#f08c38' : '#d96b16';

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <div className="flex items-center gap-2">
            <span
              className="h-2 w-2 rounded-full shrink-0"
              style={{ background: resolvedPrimary }}
            />
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              {primaryLabel}
              {hasNotional ? ` (${tr(lang, '名义去杠杆', '名義去槓桿', 'Notional')})` : ''}
            </span>
            <span className="num text-xs font-bold text-[var(--text-primary)]">
              {fmtNav(stats.lastNav)}
            </span>
            <span
              className="num rounded-[6px] px-1.5 py-0.5 text-[0.7rem] font-semibold"
              style={{
                background: stats.primaryRet >= 0 ? 'var(--up-bg)' : 'var(--down-bg)',
                color: stats.primaryRet >= 0 ? 'var(--up)' : 'var(--down)',
              }}
            >
              {fmtSignedPct(stats.primaryRet)}
            </span>
          </div>

          {hasBench && stats.benchRet !== null && (
            <div className="flex items-center gap-1.5">
              <span
                className="inline-block h-0.5 w-3 shrink-0"
                style={{ borderTop: `2px dashed ${benchStroke}` }}
              />
              {benchmarkDetail ? (
                <span
                  className="kh-hover-tip text-xs text-[var(--text-tertiary)]"
                  tabIndex={0}
                  title={benchmarkDetail}
                >
                  <span>{benchmarkLabel}</span>
                  <span className="kh-hover-tip-card">{benchmarkDetail}</span>
                </span>
              ) : (
                <span className="text-xs text-[var(--text-tertiary)]">{benchmarkLabel}</span>
              )}
              <span
                className="num text-xs font-semibold"
                style={{ color: stats.benchRet >= 0 ? 'var(--up)' : 'var(--down)' }}
              >
                {fmtSignedPct(stats.benchRet)}
              </span>
            </div>
          )}

          {hasBench && stats.alpha !== null && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-[var(--text-tertiary)]">
                {excessLabel}
                {stats.alphaByNotional ? `(${tr(lang, '名义', '名義', 'Notional')})` : ''}
              </span>
              <span
                className="num rounded-[6px] px-1.5 py-0.5 text-[0.7rem] font-semibold"
                style={{
                  background: stats.alpha >= 0 ? 'var(--up-bg)' : 'var(--down-bg)',
                  color: stats.alpha >= 0 ? 'var(--up)' : 'var(--down)',
                }}
              >
                {fmtSignedPct(stats.alpha)}
              </span>
            </div>
          )}

          {hasCum && (
            <div className="flex items-center gap-1.5">
              <span
                className="inline-block h-0.5 w-3 shrink-0"
                style={{ borderTop: '2px dotted #10b981' }}
              />
              <span className="text-xs text-[var(--text-tertiary)]">{cumulativeLabel}</span>
            </div>
          )}

          <div className="flex items-center gap-1 text-xs text-[var(--text-tertiary)]">
            <span>{maxDrawdownLabel}</span>
            <span className="num font-medium text-[var(--text-secondary)]">
              -{fmtPct(stats.maxDd)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {availableRanges.length > 0 && (
            <div className="kh-segmented" style={{ padding: '2px', borderRadius: '9px' }}>
              {availableRanges.map((rk) => (
                <button
                  key={rk}
                  type="button"
                  onClick={() => setRange(rk)}
                  className={`num kh-segmented-btn h-6 px-2 text-[0.7rem] ${range === rk ? 'is-active' : ''}`}
                  style={{ borderRadius: '7px' }}
                >
                  {rk}
                </button>
              ))}
            </div>
          )}

          {hasBench && (
            <div className="kh-segmented" style={{ padding: '2px', borderRadius: '9px' }}>
              <button
                type="button"
                onClick={() => setMode('nav')}
                className={`kh-segmented-btn h-6 px-2.5 text-[0.7rem] ${effectiveMode === 'nav' ? 'is-active' : ''}`}
                style={{
                  borderRadius: '7px',
                  ...(effectiveMode === 'nav' ? { color: 'var(--brand)' } : {}),
                }}
              >
                {navModeLabel}
              </button>
              <button
                type="button"
                onClick={() => setMode('excess')}
                className={`kh-segmented-btn h-6 px-2.5 text-[0.7rem] ${effectiveMode === 'excess' ? 'is-active' : ''}`}
                style={{
                  borderRadius: '7px',
                  ...(effectiveMode === 'excess' ? { color: 'var(--brand)' } : {}),
                }}
              >
                {excessLabel}
              </button>
            </div>
          )}
        </div>
      </div>

      <EChartBox
        option={option}
        height={height}
        resetKey={`${effectiveMode}-${range}`}
      />
    </div>
  );
}
