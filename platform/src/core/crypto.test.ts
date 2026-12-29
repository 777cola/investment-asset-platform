import { describe, expect, it } from 'vitest';
import {
  createOrRewrapVaultEnrollment,
  createVaultEnrollmentFromSha256Hash,
  sha256FallbackHex,
  sha256Hex,
} from './crypto';
import { buildVaultReleaseBundle, unlockVaultFromManifest } from './vault';
import type { PlatformDataV2 } from './schema';

describe('SHA-256 fallback parity (HTTP safe)', () => {
  it('matches Web Crypto SHA-256 bit-for-bit across ASCII, UTF-8 Chinese, and empty input', async () => {
    const cases = ['', '123456', 'Admin#2026!', '戚俊皓-布偶7-恺皓资本', 'a'.repeat(200)];
    for (const s of cases) {
      const nativeHash = await sha256Hex(s);
      const fallbackHash = sha256FallbackHex(s);
      expect(fallbackHash).toBe(nativeHash);
    }
    // RFC / FIPS known test vector for "abc"
    expect(sha256FallbackHex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
  });
});

describe('PBKDF2 + AES-GCM Hybrid Envelope Vault', () => {
  it('isolates investor slices, hides plaintext names in manifest, and allows admin re-encryption without investor passwords', async () => {
    // 测试中使用较小迭代数以加快单测，生产默认 210,000 次
    const testIter = 10_000;
    const adminEnroll = await createOrRewrapVaultEnrollment('adm-1', 'Admin#2026!', undefined, testIter);
    const invAEnroll = await createOrRewrapVaultEnrollment('inv-001', 'Alice#Pass1', undefined, testIter);
    const invBEnroll = await createOrRewrapVaultEnrollment('inv-002', 'Bob#Pass2', undefined, testIter);

    const data: PlatformDataV2 = {
      schemaVersion: 2,
      platformName: '恺皓资本',
      snapshotDate: '2026-12-25',
      settings: { defaultManagerName: '黄斐斐', managers: ['黄斐斐'], interestBasisDays: 365, manifestSalt: '' },
      adminUsers: [
        { id: 'ADM-1', username: 'boss_qjh', usernames: ['boss_alias'], name: '管理员', legacyPasswordHash: '', vault: adminEnroll },
      ],
      investors: [
        {
          id: '001',
          name: '张三',
          usernames: ['zhangsan'],
          legacyPasswordHash: '',
          vault: invAEnroll,
          joinedAt: '2026-01-01',
          lastReview: '2026-12-25',
          fixedRate: 0.08,
          rateUpdatedAt: null,
          demo: false,
          fundFlow: [{ id: 'f1', date: '2026-01-01', type: 'deposit', amount: 100_000, note: '' }],
          positionLots: [
            { id: 'l1', productId: 'P1', date: '2026-01-01', type: 'subscribe', amount: 100_000, unitNav: 1, shares: 100_000, note: '' },
          ],
          notices: [{ id: 'n1', date: '2026-12-25', title: '月度回访', detail: '张三专属纪要' }],
        },
        {
          id: '002',
          name: '李四',
          usernames: ['lisi'],
          legacyPasswordHash: '',
          vault: invBEnroll,
          joinedAt: '2026-01-01',
          lastReview: '2026-12-25',
          fixedRate: 0.12,
          rateUpdatedAt: null,
          demo: false,
          fundFlow: [{ id: 'f2', date: '2026-01-01', type: 'deposit', amount: 500_000, note: '' }],
          positionLots: [
            { id: 'l2', productId: 'P2', date: '2026-01-01', type: 'subscribe', amount: 500_000, unitNav: 1, shares: 500_000, note: '' },
          ],
          notices: [{ id: 'n2', date: '2026-12-25', title: '季报', detail: '李四专属纪要' }],
        },
      ],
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
          transactions: [{ id: 't1', date: '2026-01-01', type: 'deposit', amount: 100_000, note: '' }],
          valueHistory: [{ date: '2026-12-25', value: 120_000 }],
        },
        {
          id: 'P2',
          name: '期货',
          code: '',
          platform: '中信期货',
          category: 'futures',
          notes: '',
          createdAt: '2026-01-01',
          demo: false,
          excludeFromRiskTotal: false,
          benchmarkId: 'cta',
          status: 'active',
          closedAt: null,
          transition: null,
          phases: [],
          transactions: [{ id: 't2', date: '2026-01-01', type: 'deposit', amount: 500_000, note: '' }],
          valueHistory: [{ date: '2026-12-25', value: 550_000 }],
        },
      ],
      interestRecords: [
        { id: 'ir1', investorId: '001', date: '2026-06-01', platform: '银行', amount: 4000, note: '' },
        { id: 'ir2', investorId: '002', date: '2026-06-01', platform: '银行', amount: 25000, note: '' },
      ],
      commissionRecords: [],
      profitRecords: [],
      benchmarks: { csi1000: [], cta: [], citicComposite: [], zhongtaiComposite: [] },
    };

    const bundle = await buildVaultReleaseBundle(data, testIter);
    const manifestJson = JSON.stringify(bundle.manifest);

    // 清单中不得泄露任何明文姓名或用户名
    expect(manifestJson).not.toContain('张三');
    expect(manifestJson).not.toContain('李四');
    expect(manifestJson).not.toContain('zhangsan');
    expect(manifestJson).not.toContain('boss_qjh');

    // 张三使用别名登录，只能解出自己的分片与所持产品 P1
    const unlockedA = await unlockVaultFromManifest({
      manifest: bundle.manifest,
      role: 'investor',
      identifier: 'zhangsan',
      password: 'Alice#Pass1',
      fetchVaultFile: async (f) => bundle.files[f],
    });
    expect(unlockedA?.role).toBe('investor');
    if (unlockedA?.role === 'investor') {
      expect(unlockedA.slice.investor.name).toBe('张三');
      expect(unlockedA.slice.products.map((p) => p.id)).toEqual(['P1']);
      expect(unlockedA.slice.interestRecords).toHaveLength(1);
    }

    // 密码错误必须抛错（AES-GCM 认证标签校验失败）
    await expect(
      unlockVaultFromManifest({
        manifest: bundle.manifest,
        role: 'investor',
        identifier: '张三',
        password: 'WrongPassword',
        fetchVaultFile: async (f) => bundle.files[f],
      })
    ).rejects.toThrow();

    // 管理员解密后修改张三估值，无需知道张三密码即可重新加密发布，且张三原密码依然有效
    const unlockedAdmin = await unlockVaultFromManifest({
      manifest: bundle.manifest,
      role: 'admin',
      identifier: 'boss_qjh',
      password: 'Admin#2026!',
      fetchVaultFile: async (f) => bundle.files[f],
    });
    expect(unlockedAdmin?.role).toBe('admin');
    if (unlockedAdmin?.role === 'admin') {
      unlockedAdmin.data.products[0].valueHistory.push({ date: '2026-12-26', value: 130_000 });
      const bundle2 = await buildVaultReleaseBundle(unlockedAdmin.data, testIter);
      const unlockedA2 = await unlockVaultFromManifest({
        manifest: bundle2.manifest,
        role: 'investor',
        identifier: '张三',
        password: 'Alice#Pass1',
        fetchVaultFile: async (f) => bundle2.files[f],
      });
      expect(unlockedA2?.role).toBe('investor');
      if (unlockedA2?.role === 'investor') {
        expect(unlockedA2.slice.products[0].valueHistory.at(-1)?.value).toBe(130_000);
      }
    }
  });

  it('supports transitional sha256-hex vault migration and upgrades cleanly to independent password vault', async () => {
    const testIter = 5_000;
    const legacyHash = await sha256Hex('LegacyPass#88');
    const legacyEnroll = await createVaultEnrollmentFromSha256Hash(
      'inv-legacy01',
      legacyHash,
      undefined,
      testIter
    );
    expect(legacyEnroll.kdfInput).toBe('sha256-hex');

    const data: PlatformDataV2 = {
      schemaVersion: 2,
      platformName: '恺皓资本',
      snapshotDate: '2026-12-25',
      settings: { defaultManagerName: '黄斐斐', managers: ['黄斐斐'], interestBasisDays: 365, manifestSalt: '' },
      adminUsers: [],
      investors: [
        {
          id: '002',
          name: '妈妈',
          usernames: ['kitty'],
          legacyPasswordHash: legacyHash,
          vault: legacyEnroll,
          joinedAt: '2026-01-01',
          lastReview: '2026-12-25',
          fixedRate: 0.12,
          rateUpdatedAt: null,
          demo: false,
          fundFlow: [],
          positionLots: [],
          notices: [],
        },
      ],
      products: [],
      interestRecords: [],
      commissionRecords: [],
      profitRecords: [],
      benchmarks: { csi1000: [], cta: [], citicComposite: [], zhongtaiComposite: [] },
    };

    const bundle = await buildVaultReleaseBundle(data, testIter);
    expect(bundle.files['inv_inv-legacy01.enc.json'].kdf.input).toBe('sha256-hex');

    // 用户使用原明文密码即可正常解密兼容分片
    const unlocked = await unlockVaultFromManifest({
      manifest: bundle.manifest,
      role: 'investor',
      identifier: 'kitty',
      password: 'LegacyPass#88',
      fetchVaultFile: async (f) => bundle.files[f],
    });
    expect(unlocked?.role).toBe('investor');
    if (unlocked?.role === 'investor') {
      expect(unlocked.slice.investor.id).toBe('002');
    }

    // 错密码必须被拒绝
    await expect(
      unlockVaultFromManifest({
        manifest: bundle.manifest,
        role: 'investor',
        identifier: 'kitty',
        password: 'WrongPassword',
        fetchVaultFile: async (f) => bundle.files[f],
      })
    ).rejects.toThrow();

    // 管理员重设新口令后，升级为标准 password KDF，旧密码失效、新密码解密成功
    const upgradedEnroll = await createOrRewrapVaultEnrollment(
      'inv-legacy01',
      'FreshStrong#2026',
      legacyEnroll.dekB64,
      testIter
    );
    expect(upgradedEnroll.kdfInput).toBe('password');
    data.investors[0].vault = upgradedEnroll;
    data.investors[0].legacyPasswordHash = '';
    const bundle2 = await buildVaultReleaseBundle(data, testIter);
    expect(bundle2.files['inv_inv-legacy01.enc.json'].kdf.input).toBeUndefined();

    await expect(
      unlockVaultFromManifest({
        manifest: bundle2.manifest,
        role: 'investor',
        identifier: '妈妈',
        password: 'LegacyPass#88',
        fetchVaultFile: async (f) => bundle2.files[f],
      })
    ).rejects.toThrow();

    const unlockedUpgraded = await unlockVaultFromManifest({
      manifest: bundle2.manifest,
      role: 'investor',
      identifier: '妈妈',
      password: 'FreshStrong#2026',
      fetchVaultFile: async (f) => bundle2.files[f],
    });
    expect(unlockedUpgraded?.role).toBe('investor');
  });
});
