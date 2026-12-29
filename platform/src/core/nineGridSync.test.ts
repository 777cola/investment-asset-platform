import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { createOrRewrapVaultEnrollment } from './crypto';
import { InvestorSliceV2Schema, type PlatformDataV2 } from './schema';
import { buildInvestorSlice, buildVaultReleaseBundle } from './vault';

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

  it('validates live data/demo.json nine-grid alignment and baseline normalization', () => {
    const demoPath = path.resolve(__dirname, '../../../data/demo.json');
    expect(fs.existsSync(demoPath)).toBe(true);
    const demo = InvestorSliceV2Schema.parse(JSON.parse(fs.readFileSync(demoPath, 'utf-8')));

    expect(demo.investor.demo).toBe(true);
    expect(demo.snapshotDate).toBe(demo.investor.lastReview);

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
});
