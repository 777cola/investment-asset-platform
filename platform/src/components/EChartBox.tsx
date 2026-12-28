import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { LineChart, PieChart, BarChart } from 'echarts/charts';
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  DataZoomComponent,
  MarkLineComponent,
  MarkPointComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsCoreOption } from 'echarts/core';

echarts.use([
  LineChart,
  PieChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  DataZoomComponent,
  MarkLineComponent,
  MarkPointComponent,
  CanvasRenderer,
]);

export { echarts };

interface EChartBoxProps {
  option: EChartsCoreOption;
  height?: number;
  className?: string;
  resetKey?: string;
}

export function EChartBox({ option, height = 280, className = '', resetKey }: EChartBoxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);
  const prevResetKeyRef = useRef<string | undefined>(resetKey);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = echarts.init(el, undefined, { renderer: 'canvas' });
    instanceRef.current = chart;

    const observer = new ResizeObserver(() => {
      chart.resize();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      chart.dispose();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = instanceRef.current;
    if (!chart) return;
    if (prevResetKeyRef.current !== resetKey) {
      chart.clear();
      prevResetKeyRef.current = resetKey;
    }
    chart.setOption(option, { notMerge: true });
  }, [option, resetKey]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ width: '100%', height: `${height}px` }}
    />
  );
}

export function getChartPalette(theme: 'light' | 'dark') {
  const isDark = theme === 'dark';
  return {
    isDark,
    brand: isDark ? '#5b93f5' : '#1a4b8c',
    bench: isDark ? '#f08c38' : '#d96b16',
    text: isDark ? '#94a3b8' : '#64748b',
    textStrong: isDark ? '#f1f5f9' : '#0f172a',
    surface: isDark ? '#131a26' : '#ffffff',
    gridLine: isDark ? 'rgba(148, 163, 184, 0.09)' : 'rgba(15, 23, 42, 0.055)',
    axisLine: isDark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(15, 23, 42, 0.11)',
    baseline: isDark ? 'rgba(148, 163, 184, 0.30)' : 'rgba(100, 116, 139, 0.30)',
    tooltipBg: isDark ? 'rgba(19, 26, 38, 0.96)' : 'rgba(255, 255, 255, 0.98)',
    tooltipBorder: isDark ? 'rgba(148, 163, 184, 0.20)' : 'rgba(15, 23, 42, 0.10)',
    zoomBg: isDark ? 'rgba(30, 41, 59, 0.40)' : 'rgba(241, 244, 248, 0.85)',
    zoomFiller: isDark ? 'rgba(91, 147, 245, 0.20)' : 'rgba(26, 75, 140, 0.11)',
    up: isDark ? '#34d399' : '#15803d',
    upRgbaStrong: isDark ? 'rgba(52, 211, 153, 0.24)' : 'rgba(21, 128, 61, 0.18)',
    upRgbaSoft: isDark ? 'rgba(52, 211, 153, 0.02)' : 'rgba(21, 128, 61, 0.02)',
    down: isDark ? '#f87171' : '#dc2626',
    downRgbaStrong: isDark ? 'rgba(248, 113, 113, 0.24)' : 'rgba(220, 38, 38, 0.18)',
    downRgbaSoft: isDark ? 'rgba(248, 113, 113, 0.02)' : 'rgba(220, 38, 38, 0.02)',
    series: isDark
      ? [
          '#5b93f5',
          '#f08c38',
          '#34d399',
          '#a78bfa',
          '#22d3ee',
          '#fb7185',
          '#94a3b8',
          '#60a5fa',
          '#10b981',
        ]
      : [
          '#1a4b8c',
          '#d96b16',
          '#15803d',
          '#5b5bd6',
          '#0e7490',
          '#be185d',
          '#475569',
          '#2563eb',
          '#059669',
        ],
  };
}
