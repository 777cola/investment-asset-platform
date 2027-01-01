import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createOrRewrapVaultEnrollment } from './crypto';
import { computeProductAnalytics } from './finance';
import {
  computeDemoQuantMetrics,
  deriveDemoAnnualPhases,
  resolveDemoBenchmark,
} from './demoBenchmarks';
import { InvestorSliceV2Schema, upgradeLegacyToV2, type PlatformDataV2 } from './schema';
import { buildInvestorSlice, buildVaultReleaseBundle } from './vault';
import { createTranslator } from '../i18n/dict';
import { ProductDetailView } from '../components/ProductDetailView';
import { InvestorPortal } from '../pages/investor/InvestorPortal';

describe('Nine-grid demo sync & snapshotDate isolation', () => {
  it('isolates demo lastReview from real investor slices and manifest snapshotDate', async () => {
    const testIter = 5_000;
    const invEnroll = await createOrRewrapVaultEnrollment('inv-real01', 'Pass#2026!', undefined, testIter);

    const data: PlatformDataV2 = {
      schemaVersion: 2,
      platformName: '恺皓资本',
      snapshotDate: '2026-12-25',
      settings: { defaultManagerName: '黄斐斐', managers: ['黄斐斐'], interestBasisDays: 365, manifestSalt: '' },
      adminUsers: [],
      investors: [
        {
          id: '001',
          name: '真实投资人',
          usernames: [],
          legacyPasswordHash: '',
          vault: invEnroll,
          joinedAt: '2026-01-01',
          lastReview: '2026-12-25',
          fixedRate: null,
          rateUpdatedAt: null,
          demo: false,
          fundFlow: [],
          positionLots: [],
          notices: [],
        },
        {
          id: '006',
          name: '演示',
          usernames: [],
          legacyPasswordHash: '',
          vault: null,
          joinedAt: '2024-01-01',
          lastReview: '2026-12-29',
          fixedRate: null,
          rateUpdatedAt: null,
          demo: true,
          fundFlow: [{ id: 'ff1', date: '2024-01-01', type: 'deposit', amount: 900_000, note: '' }],
          positionLots: [
            {
              id: 'lot1',
              productId: 'NINE-01',
              date: '2024-01-02',
              type: 'subscribe',
              amount: 100_000,
              unitNav: 1.0,
              shares: 100_000,
              note: '',
            },
          ],
          notices: [],
        },
      ],
      products: [
        {
          id: 'NINE-01',
          name: 'A股',
          code: '000300.SH',
          platform: '沪深300',
          category: 'equity',
          notes: '',
          createdAt: '2024-01-01',
          demo: true,
          excludeFromRiskTotal: false,
          benchmarkId: 'hs300',
          status: 'active',
          closedAt: null,
          transition: null,
          phases: [],
          transactions: [{ id: 'tx1', date: '2024-01-02', type: 'deposit', amount: 100_000, note: '' }],
          valueHistory: [
            { date: '2024-01-02', value: 100_000 },
            { date: '2026-12-29', value: 115_523 },
          ],
        },
      ],
      interestRecords: [],
      commissionRecords: [],
      profitRecords: [],
      benchmarks: { csi1000: [], cta: [], citicComposite: [], zhongtaiComposite: [] },
    };

    const realSlice = buildInvestorSlice(data, data.investors[0]);
    const demoSlice = buildInvestorSlice(data, data.investors[1]);
    const bundle = await buildVaultReleaseBundle(data, testIter);

    expect(realSlice.snapshotDate).toBe('2026-12-25');
    expect(demoSlice.snapshotDate).toBe('2026-12-29');
    expect(bundle.manifest.snapshotDate).toBe('2026-12-25');
    expect(bundle.demoData?.snapshotDate).toBe('2026-12-29');
  });

  it('validates live data/demo.json nine-grid alignment and manifest snapshotDate parity', () => {
    const demoPath = path.resolve(__dirname, '../../../data/demo.json');
    const manifestPath = path.resolve(__dirname, '../../../data/vault/manifest.json');
    expect(fs.existsSync(demoPath)).toBe(true);
    expect(fs.existsSync(manifestPath)).toBe(true);
    const demo = InvestorSliceV2Schema.parse(JSON.parse(fs.readFileSync(demoPath, 'utf-8')));
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as { snapshotDate: string };

    expect(demo.investor.demo).toBe(true);
    expect(demo.snapshotDate).toBe(demo.investor.lastReview);
    expect(manifest.snapshotDate >= demo.snapshotDate).toBe(true);

    const nineIds = Array.from({ length: 9 }, (_, idx) => `NINE-0${idx + 1}`);
    const byId = new Map(demo.products.map((p) => [p.id, p]));
    const refDates = byId.get('NINE-01')?.valueHistory.map((pt) => pt.date) ?? [];

    expect(refDates.length).toBeGreaterThanOrEqual(722);
    expect(refDates[0]).toBe('2024-01-02');

    for (const id of nineIds) {
      const prod = byId.get(id);
      expect(prod, `missing ${id}`).toBeDefined();
      expect(prod!.demo).toBe(true);
      expect(prod!.valueHistory[0]).toEqual({ date: '2024-01-02', value: 100_000 });
      expect(prod!.valueHistory.map((pt) => pt.date)).toEqual(refDates);
    }
  });

  it('passes sync-nine-grid.py offline self-test (alignment, ffill, append-only immutability, idempotency)', () => {
    const scriptPath = path.resolve(__dirname, '../../scripts/sync-nine-grid.mjs');
    const out = execFileSync(process.execPath, [scriptPath, '--self-test'], {
      encoding: 'utf-8',
      timeout: 30_000,
    });
    expect(out).toContain('Self-test PASSED');
  });

  it('computes exact annual compounding, benchmark alpha, and quant metrics for all 9 demo assets', () => {
    const demoPath = path.resolve(__dirname, '../../../data/demo.json');
    const demo = InvestorSliceV2Schema.parse(JSON.parse(fs.readFileSync(demoPath, 'utf-8')));

    // NINE-01 (CSI 300) must fall back to nineGridEqual instead of self-comparing to hs300
    const nine01 = demo.products.find((p) => p.id === 'NINE-01')!;
    const resolvedFallback = resolveDemoBenchmark(nine01, demo.products, 'hs300', 'zh');
    expect(resolvedFallback.mode).toBe('nineGridEqual');

    for (const prod of demo.products) {
      const pa = computeProductAnalytics(prod, []);
      const years = deriveDemoAnnualPhases(pa.navSeries);
      expect(years.map((y) => y.year)).toEqual([...new Set(pa.navSeries.map((pt) => pt.date.slice(0, 4)))]);

      const bench = resolveDemoBenchmark(prod, demo.products, 'nineGridEqual', 'zh');
      const fullMetrics = computeDemoQuantMetrics(pa.navSeries, bench.data, bench.exactOnly);

      expect(Number.isFinite(fullMetrics.periodReturn)).toBe(true);
      expect(fullMetrics.benchReturn).not.toBeNull();
      expect(fullMetrics.excessReturn).not.toBeNull();
      expect(fullMetrics.annualizedReturn).not.toBeNull();
      expect(fullMetrics.annualizedVolatility).not.toBeNull();
      expect(fullMetrics.sharpeRatio).not.toBeNull();
      expect(fullMetrics.winRate).not.toBeNull();
      expect(fullMetrics.maxDrawdown).toBeGreaterThan(0);

      // 校验各年度连乘精确等于全周期收益
      let compounded = 1;
      for (const y of years) {
        const ym = computeDemoQuantMetrics(y.navPoints, bench.data, bench.exactOnly);
        compounded *= 1 + ym.periodReturn;
      }
      expect(compounded - 1).toBeCloseTo(fullMetrics.periodReturn, 4);
    }
  });

  it('renders demo ProductDetailView and InvestorPortal positions without NaN and isolates admin detail view', () => {
    const demoPath = path.resolve(__dirname, '../../../data/demo.json');
    const demo = InvestorSliceV2Schema.parse(JSON.parse(fs.readFileSync(demoPath, 'utf-8')));
    const nine07Points = demo.products.find((p) => p.id === 'NINE-07')?.valueHistory.length ?? 0;
    expect(nine07Points).toBeGreaterThanOrEqual(725);

    for (const lang of ['zh', 'zh-hant', 'en'] as const) {
      const t = createTranslator(lang);
      const detailHtml = renderToStaticMarkup(
        React.createElement(ProductDetailView, {
          products: demo.products,
          selectedProductId: 'NINE-07',
          onSelectProduct: () => {},
          profitRecords: [],
          commissionRecords: [],
          benchmarks: demo.benchmarks,
          theme: 'light',
          lang,
          t,
        })
      );
      expect(detailHtml).not.toContain('NaN');
      expect(detailHtml).not.toContain('——');
      expect(detailHtml).toContain('COMEX');
      expect(detailHtml).toContain('2024');
      expect(detailHtml).toContain('2026');
      if (lang === 'zh') {
        expect(detailHtml).toContain('九宫格资产深度详情');
        expect(detailHtml).toContain('相对基准超额');
        expect(detailHtml).toContain('分年度收益与超额表现对比');
        expect(detailHtml).toContain('九宫格同期横向排位');
        expect(detailHtml).toContain(`${nine07Points} 条记录`);
      } else if (lang === 'en') {
        expect(detailHtml).toContain('9-Box Asset Deep Dive');
        expect(detailHtml).toContain('Annual Performance &amp; Alpha Breakdown');
      }
    }

    const tZh = createTranslator('zh');
    const demoOverviewHtml = renderToStaticMarkup(
      React.createElement(InvestorPortal, {
        slice: demo,
        activeTab: 'overview',
        theme: 'light',
        lang: 'zh',
        t: tZh,
      })
    );
    expect(demoOverviewHtml).toContain('点击任意资产卡片可查看历史净值');
    expect(demoOverviewHtml).toContain('超额');
    expect(demoOverviewHtml).not.toContain('NaN');

    const demoPositionsHtml = renderToStaticMarkup(
      React.createElement(InvestorPortal, {
        slice: demo,
        activeTab: 'positions',
        theme: 'dark',
        lang: 'zh',
        t: tZh,
      })
    );
    expect(demoPositionsHtml).toContain('各产品单位净值与累计净值走势');
    expect(demoPositionsHtml).toContain('对比组合');
    expect(demoPositionsHtml).toContain('对比沪深300');
    expect(demoPositionsHtml).toContain('对比同类');
    expect(demoPositionsHtml).toContain('查看详情');
    expect(demoPositionsHtml).not.toContain('NaN');

    // 确保管理后台查看实盘产品详情时绝不混入演示资产按钮
    const localBackupPath = path.resolve(__dirname, '../../.local/latest.backup.json');
    if (fs.existsSync(localBackupPath)) {
      const v2 = upgradeLegacyToV2(JSON.parse(fs.readFileSync(localBackupPath, 'utf-8')));
      const adminDetailHtml = renderToStaticMarkup(
        React.createElement(ProductDetailView, {
          products: v2.products,
          selectedProductId: 'NEW-1776613360355',
          onSelectProduct: () => {},
          profitRecords: v2.profitRecords,
          commissionRecords: v2.commissionRecords,
          benchmarks: v2.benchmarks,
          theme: 'light',
          lang: 'zh',
          t: tZh,
        })
      );
      expect(adminDetailHtml).not.toContain('COMEX 黄金');
      expect(adminDetailHtml).not.toContain('九宫格资产深度详情');
      expect(adminDetailHtml).toContain('策略产品深度详情');
    }
  });
});
