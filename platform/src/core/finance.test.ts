import { describe, expect, it } from 'vitest';
import {
  buildFixedInterestTimeline,
  buildInvestorPortfolioCurve,
  computeInvestorAnalytics,
  computePlatformSummary,
  computeProductAnalytics,
  computeSegmentedInterest,
  diffDaysUtc,
  getProductNavAtDate,
} from './finance';
import type { InvestorV2, PlatformDataV2, ProductV2, ProfitRecord } from './schema';

describe('diffDaysUtc', () => {
  it('computes exact calendar day spans across leap years and month boundaries', () => {
    expect(diffDaysUtc('2026-01-01', '2026-01-01')).toBe(0);
    expect(diffDaysUtc('2026-01-05', '2026-01-17')).toBe(12);
    expect(diffDaysUtc('2024-02-28', '2024-03-01')).toBe(2);
    expect(diffDaysUtc('2025-06-23', '2026-06-23')).toBe(365);
  });
});

describe('computeProductAnalytics (Unit NAV + Cumulative NAV)', () => {
  it('computes clean Unit NAV unaffected by mid-period deposits and withdrawals', () => {
    const product: ProductV2 = {
      id: 'P-STOCK',
      name: '股票',
      code: '',
      platform: '东方财富',
      category: 'equity',
      notes: '',
      createdAt: '2026-01-01',
      demo: false,
      excludeFromRiskTotal: false,
      benchmarkId: 'csi1000',
      status: 'active',
      closedAt: null,
      transition: null,
      phases: [],
      transactions: [
        { id: 't1', date: '2026-01-01', type: 'deposit', amount: 100_000, note: '' },
        // 市场涨 20% 后（净值 1.20），再追加 120,000（折算 100,000 份，总份额 200,000）
        { id: 't2', date: '2026-02-01', type: 'deposit', amount: 120_000, note: '' },
      ],
      valueHistory: [
        { date: '2026-01-01', value: 100_000 },
        { date: '2026-01-31', value: 120_000 },
        // 追加 120,000 后市值 240,000，净值应仍为 1.2000，不被申购拉平
        { date: '2026-02-01', value: 240_000 },
        // 之后再涨 10% 至 264,000，净值应为 1.3200
        { date: '2026-03-01', value: 264_000 },
      ],
    };

    const res = computeProductAnalytics(product, []);
    expect(res.netInvested).toBe(220_000);
    expect(res.navSeries[1].unitNav).toBeCloseTo(1.2, 6);
    expect(res.navSeries[2].unitNav).toBeCloseTo(1.2, 6);
    expect(res.latestUnitNav).toBeCloseTo(1.32, 6);
    expect(res.twrReturn).toBeCloseTo(0.32, 6);
  });

  it('tracks Cumulative NAV separately when profits are extracted', () => {
    const product: ProductV2 = {
      id: 'P-FUT',
      name: '期货',
      code: '',
      platform: '中信期货',
      category: 'futures',
      notes: '',
      createdAt: '2026-03-29',
      demo: false,
      excludeFromRiskTotal: false,
      benchmarkId: 'cta',
      status: 'active',
      closedAt: null,
      transition: null,
      phases: [],
      transactions: [{ id: 't1', date: '2026-03-29', type: 'deposit', amount: 1_500_000, note: '' }],
      valueHistory: [
        { date: '2026-03-29', value: 1_500_000 },
        { date: '2026-05-06', value: 1_200_000 },
      ],
    };
    const profits: ProfitRecord[] = [
      { id: 'pr1', productId: 'P-FUT', date: '2026-04-01', amount: 150_000, note: '' },
    ];

    const res = computeProductAnalytics(product, profits);
    expect(res.latestUnitNav).toBeCloseTo(0.8, 6);
    // 每份累计提取利润 150,000 / 1,500,000 = 0.10，累计净值 = 0.90
    expect(res.latestCumulativeNav).toBeCloseTo(0.9, 6);
    expect(res.maxDrawdown).toBeCloseTo(0.2, 6);
    expect(getProductNavAtDate(res, '2026-04-15')).toBeCloseTo(1.0, 6);
    expect(getProductNavAtDate(res, '2026-05-06')).toBeCloseTo(0.8, 6);
  });
});

describe('computeSegmentedInterest', () => {
  it('accrues interest accurately per cash-flow balance segment rather than flat joinedAt', () => {
    const flows = [
      { id: 'f1', date: '2026-01-01', type: 'deposit' as const, amount: 100_000, note: '' },
      { id: 'f2', date: '2026-02-01', type: 'deposit' as const, amount: 100_000, note: '' }, // 31 days at 100k
      { id: 'f3', date: '2026-03-01', type: 'withdrawal' as const, amount: 50_000, note: '' }, // 28 days at 200k
    ];
    // As of 2026-03-31 -> 30 days at 150k
    const res = computeSegmentedInterest(flows, 0.1, [], '2026-03-31', 365);
    const expected =
      (100_000 * 0.1 * 31) / 365 + (200_000 * 0.1 * 28) / 365 + (150_000 * 0.1 * 30) / 365;

    expect(res.segments).toHaveLength(3);
    expect(res.totalAccrued).toBeCloseTo(expected, 6);
    expect(res.effectiveStartDate).toBe('2026-01-01');
  });

  it('nets same-day deposit and withdrawal without negative principal', () => {
    const flows = [
      { id: 'f1', date: '2026-03-01', type: 'deposit' as const, amount: 100_000, note: '' },
      { id: 'f2', date: '2026-03-01', type: 'withdrawal' as const, amount: 100_000, note: '' },
    ];
    const res = computeSegmentedInterest(flows, 0.12, [], '2026-04-01', 365);
    expect(res.totalAccrued).toBe(0);
  });

  it('excludes pass-through records marked excludeFromInterest from paid totals and timeline', () => {
    const flows = [
      { id: 'f1', date: '2026-01-01', type: 'deposit' as const, amount: 1_000_000, note: '' },
    ];
    const records = [
      { id: 'i1', investorId: '002', date: '2026-03-27', platform: '银行转账', amount: 55_958, note: '代持私募赎回收益转付（不计入利息）', excludeFromInterest: true },
      { id: 'i2', investorId: '002', date: '2026-04-29', platform: '平安银行', amount: 17_500, note: '12% 结息' },
    ];
    const res = computeSegmentedInterest(flows, 0.12, records, '2026-05-01', 365);
    expect(res.totalPaid).toBe(17_500);
    expect(res.unpaidBalance).toBeCloseTo(res.totalAccrued - 17_500, 6);

    const timeline = buildFixedInterestTimeline(flows, 0.12, records, '2026-05-01', 0, 365);
    const marEnd = timeline.find((pt) => pt.date === '2026-03-31');
    const mayEnd = timeline.find((pt) => pt.date === '2026-05-01');
    expect(marEnd?.paid).toBe(0);
    expect(mayEnd?.paid).toBe(17_500);
  });
});

describe('computeInvestorAnalytics & portfolio curve', () => {
  it('separates realized and unrealized PnL using average-cost share lots', () => {
    const product: ProductV2 = {
      id: 'P1',
      name: '基金',
      code: '',
      platform: '招行',
      category: 'fund',
      notes: '',
      createdAt: '2026-01-01',
      demo: false,
      excludeFromRiskTotal: false,
      benchmarkId: 'csi1000',
      status: 'active',
      closedAt: null,
      transition: null,
      phases: [],
      transactions: [{ id: 't1', date: '2026-01-01', type: 'deposit', amount: 100_000, note: '' }],
      valueHistory: [
        { date: '2026-01-01', value: 100_000 },
        { date: '2026-02-01', value: 120_000 },
        { date: '2026-03-01', value: 150_000 },
      ],
    };
    const investor: InvestorV2 = {
      id: '001',
      name: '测试投资人',
      usernames: [],
      legacyPasswordHash: '',
      vault: null,
      joinedAt: '2026-01-01',
      lastReview: '2026-03-01',
      fixedRate: 0.08,
      rateUpdatedAt: null,
      demo: false,
      fundFlow: [
        { id: 'ff1', date: '2026-01-01', type: 'deposit', amount: 100_000, note: '' },
        { id: 'ff2', date: '2026-02-01', type: 'withdrawal', amount: 60_000, note: '' },
      ],
      positionLots: [
        // 1.00 净值申购 100,000 份
        {
          id: 'l1',
          productId: 'P1',
          date: '2026-01-01',
          type: 'subscribe',
          amount: 100_000,
          unitNav: 1.0,
          shares: 100_000,
          note: '',
        },
        // 1.20 净值赎回 50,000 份（拿回 60,000，已实现收益 +10,000）
        {
          id: 'l2',
          productId: 'P1',
          date: '2026-02-01',
          type: 'redeem',
          amount: 60_000,
          unitNav: 1.2,
          shares: 50_000,
          note: '',
        },
      ],
      notices: [],
    };

    const res = computeInvestorAnalytics(investor, [product], [], [], '2026-03-01');
    // 剩余 50,000 份，成本 50,000，最新净值 1.50 -> 市值 75,000，未实现 +25,000，已实现 +10,000
    expect(res.positions[0].shares).toBeCloseTo(50_000, 4);
    expect(res.positions[0].marketValue).toBeCloseTo(75_000, 2);
    expect(res.totalRealizedPnl).toBeCloseTo(10_000, 2);
    expect(res.totalUnrealizedPnl).toBeCloseTo(25_000, 2);
    expect(res.totalPnl).toBeCloseTo(35_000, 2);

    const curve = buildInvestorPortfolioCurve(investor, [product], []);
    expect(curve).toHaveLength(3);
    expect(curve[0].value).toBeCloseTo(1.0, 4);
    expect(curve[2].value).toBeCloseTo(1.5, 4);
  });

  it('computes platform summary subtracting withdrawals and separating cash', () => {
    const data: PlatformDataV2 = {
      schemaVersion: 2,
      platformName: 'Test',
      snapshotDate: '2026-06-01',
      settings: { defaultManagerName: 'M', managers: ['M'], interestBasisDays: 365, manifestSalt: '' },
      adminUsers: [],
      investors: [],
      products: [
        {
          id: 'P1',
          name: '股票',
          code: '',
          platform: '东方财富',
          category: 'equity',
          notes: '',
          createdAt: '2026-01-01',
          demo: false,
          excludeFromRiskTotal: false,
          benchmarkId: 'csi1000',
          status: 'active',
          closedAt: null,
          transition: null,
          phases: [],
          transactions: [
            { id: 't1', date: '2026-01-01', type: 'deposit', amount: 600_000, note: '' },
            { id: 't2', date: '2026-02-01', type: 'withdrawal', amount: 100_000, note: '' },
          ],
          valueHistory: [{ date: '2026-06-01', value: 550_000 }],
        },
        {
          id: 'CASH',
          name: '现金',
          code: '',
          platform: '银行',
          category: 'cash',
          notes: '',
          createdAt: '2026-01-01',
          demo: false,
          excludeFromRiskTotal: true,
          benchmarkId: null,
          status: 'active',
          closedAt: null,
          transition: null,
          phases: [],
          transactions: [{ id: 'c1', date: '2026-01-01', type: 'deposit', amount: 200_000, note: '' }],
          valueHistory: [{ date: '2026-06-01', value: 200_000 }],
        },
      ],
      interestRecords: [
        { id: 'i1', investorId: '001', date: '2026-05-01', platform: '银行', amount: 10_000, note: '' },
        { id: 'i2', investorId: '001', date: '2026-05-02', platform: '银行', amount: 55_958, note: '代持转付', excludeFromInterest: true },
      ],
      commissionRecords: [{ id: 'c1', managerName: 'M', date: '2026-05-01', platform: '银行', amount: 15_000, note: '' }],
      profitRecords: [{ id: 'pr1', productId: 'P1', date: '2026-05-01', amount: 80_000, note: '' }],
      benchmarks: { csi1000: [], cta: [], citicComposite: [], zhongtaiComposite: [] },
    };

    const sum = computePlatformSummary(data);
    expect(sum.totalRiskInvested).toBe(500_000);
    expect(sum.totalRiskValue).toBe(550_000);
    expect(sum.cashReserveValue).toBe(200_000);
    expect(sum.totalAum).toBe(750_000);
    expect(sum.totalInterestPaid).toBe(10_000);
    expect(sum.retainedSurplus).toBe(55_000);
  });
});
