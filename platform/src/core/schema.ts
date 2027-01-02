import { z } from 'zod';

/* ── 基础类型 ── */

export const AssetCategorySchema = z.enum([
  'equity',
  'fund',
  'futures',
  'bond',
  'commodity',
  'reit',
  'cash',
  'other',
]);
export type AssetCategory = z.infer<typeof AssetCategorySchema>;

export const BenchmarkIdSchema = z.enum([
  'csi1000',
  'cta',
  'hs300',
  'citicComposite',
  'zhongtaiComposite',
]);
export type BenchmarkId = z.infer<typeof BenchmarkIdSchema>;

export const ProductStatusSchema = z.enum(['active', 'winding_down', 'closed']);
export type ProductStatus = z.infer<typeof ProductStatusSchema>;

export const TransitionTrancheSchema = z.object({
  date: z.string().min(1),
  amount: z.number().nonnegative(),
  note: z.string().default(''),
});
export type TransitionTranche = z.infer<typeof TransitionTrancheSchema>;

export const ProductTransitionSchema = z.object({
  targetProductId: z.string().min(1),
  date: z.string().min(1),
  amount: z.number().nonnegative(),
  mode: z.enum(['full', 'partial']).default('full'),
  basePrincipal: z.number().positive().optional(),
  note: z.string().default(''),
  tranches: z.array(TransitionTrancheSchema).default([]),
});
export type ProductTransition = z.infer<typeof ProductTransitionSchema>;

export const InvestorRoleSchema = z.enum(['fixed_protected', 'self', 'aggregate', 'demo']);
export type InvestorRole = z.infer<typeof InvestorRoleSchema>;

export const ProductPhaseSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  labelEn: z.string().optional(),
  labelHant: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  capitalStructure: z.string().optional(),
  cooperationTerms: z.string().optional(),
  statusNote: z.string().optional(),
  ownerPrincipal: z.number().optional(),
  managerMargin: z.number().optional(),
  compensationReceived: z.number().optional(),
  profitSplitRatio: z.string().optional(),
});
export type ProductPhase = z.infer<typeof ProductPhaseSchema>;

export const CashFlowSchema = z.object({
  id: z.string().default(''),
  date: z.string().min(1),
  type: z.enum(['deposit', 'withdrawal']),
  amount: z.number().nonnegative(),
  note: z.string().default(''),
});
export type CashFlowItem = z.infer<typeof CashFlowSchema>;

export const NavPointSchema = z.object({
  date: z.string().min(1),
  value: z.number().nonnegative(),
});
export type NavPoint = z.infer<typeof NavPointSchema>;

export const ProductV2Schema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  code: z.string().default(''),
  platform: z.string().default(''),
  category: AssetCategorySchema.default('other'),
  notes: z.string().default(''),
  createdAt: z.string().default(''),
  demo: z.boolean().default(false),
  excludeFromRiskTotal: z.boolean().default(false),
  benchmarkId: BenchmarkIdSchema.nullable().default(null),
  status: ProductStatusSchema.default('active'),
  closedAt: z.string().nullable().default(null),
  transition: ProductTransitionSchema.nullable().default(null),
  phases: z.array(ProductPhaseSchema).default([]),
  transactions: z.array(CashFlowSchema).default([]),
  valueHistory: z.array(NavPointSchema).default([]),
  /** 期货账户去杠杆名义本金净值序列（用于与 1x 无杠杆基准指数做同口径对比与超额计算） */
  notionalNavHistory: z.array(NavPointSchema).optional(),
});
export type ProductV2 = z.infer<typeof ProductV2Schema>;

export const PositionLotSchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  date: z.string().min(1),
  type: z.enum(['subscribe', 'redeem']),
  amount: z.number().nonnegative(),
  unitNav: z.number().positive(),
  shares: z.number().nonnegative(),
  note: z.string().default(''),
});
export type PositionLot = z.infer<typeof PositionLotSchema>;

export const NoticeItemSchema = z.object({
  id: z.string().default(''),
  date: z.string().min(1),
  title: z.string().min(1),
  detail: z.string().default(''),
});
export type NoticeItem = z.infer<typeof NoticeItemSchema>;

export const VaultKdfInputSchema = z.enum(['password', 'sha256-hex']);
export type VaultKdfInput = z.infer<typeof VaultKdfInputSchema>;

export const VaultEnrollmentSchema = z.object({
  slotId: z.string().min(1),
  dekB64: z.string().min(1),
  saltB64: z.string().min(1),
  wrappedDekIvB64: z.string().min(1),
  wrappedDekB64: z.string().min(1),
  kdfInput: VaultKdfInputSchema.default('password'),
  updatedAt: z.string().default(''),
});
export type VaultEnrollment = z.infer<typeof VaultEnrollmentSchema>;

export const InvestorV2Schema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  usernames: z.array(z.string()).default([]),
  /** 仅用于从旧版明文 latest.json 平滑过渡，新 Vault 模式下可置空 */
  legacyPasswordHash: z.string().default(''),
  vault: VaultEnrollmentSchema.nullable().default(null),
  joinedAt: z.string().default(''),
  lastReview: z.string().default(''),
  fixedRate: z.number().min(0).max(1).nullable().default(null),
  rateUpdatedAt: z.string().nullable().default(null),
  investorRole: InvestorRoleSchema.optional(),
  principalProtected: z.boolean().optional(),
  demo: z.boolean().default(false),
  fundFlow: z.array(CashFlowSchema).default([]),
  positionLots: z.array(PositionLotSchema).default([]),
  notices: z.array(NoticeItemSchema).default([]),
});
export type InvestorV2 = z.infer<typeof InvestorV2Schema>;

export const AdminUserV2Schema = z.object({
  id: z.string().min(1),
  username: z.string().min(1),
  usernames: z.array(z.string()).default([]),
  name: z.string().min(1),
  legacyPasswordHash: z.string().default(''),
  vault: VaultEnrollmentSchema.nullable().default(null),
});
export type AdminUserV2 = z.infer<typeof AdminUserV2Schema>;

export const InterestRecordSchema = z.object({
  id: z.string().min(1),
  investorId: z.string().min(1),
  date: z.string().min(1),
  platform: z.string().min(1),
  amount: z.number().positive(),
  note: z.string().default(''),
  /** 非利息代持转付标记（如代持私募/理财赎回收益转付）：保留流水留痕，但从全部已发利息、未付应计、图表与利润瀑布中剔除 */
  excludeFromInterest: z.boolean().optional(),
});
export type InterestRecord = z.infer<typeof InterestRecordSchema>;

export function isCountedInterestRecord(
  record: Pick<InterestRecord, 'excludeFromInterest'>
): boolean {
  return record.excludeFromInterest !== true;
}

export const CommissionRecordSchema = z.object({
  id: z.string().min(1),
  managerName: z.string().min(1),
  date: z.string().min(1),
  platform: z.string().min(1),
  amount: z.number().positive(),
  note: z.string().default(''),
  productId: z.string().optional(),
  phaseId: z.string().optional(),
});
export type CommissionRecord = z.infer<typeof CommissionRecordSchema>;

export const ProfitRecordSchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  date: z.string().min(1),
  amount: z.number().positive(),
  note: z.string().default(''),
  phaseId: z.string().optional(),
});
export type ProfitRecord = z.infer<typeof ProfitRecordSchema>;

export const BenchmarkSeriesSchema = z.object({
  csi1000: z.array(NavPointSchema).default([]),
  cta: z.array(NavPointSchema).default([]),
  citicComposite: z.array(NavPointSchema).default([]),
  zhongtaiComposite: z.array(NavPointSchema).default([]),
});
export type BenchmarkSeries = z.infer<typeof BenchmarkSeriesSchema>;

export const ReportSubscriptionsSchema = z.object({
  dailyInvestorIds: z.array(z.string()).default(['007', '001']),
  includeFridayWeekly: z.boolean().default(true),
  sendTime: z.string().default('19:00'),
  language: z.enum(['zh', 'zh-hant', 'en']).default('zh'),
  updatedAt: z.string().optional(),
});
export type ReportSubscriptions = z.infer<typeof ReportSubscriptionsSchema>;

export const PlatformSettingsSchema = z.object({
  defaultManagerName: z.string().default('黄斐斐'),
  managers: z.array(z.string()).default(['黄斐斐']),
  interestBasisDays: z.number().default(365),
  manifestSalt: z.string().default(''),
  reportSubscriptions: ReportSubscriptionsSchema.optional(),
});
export type PlatformSettings = z.infer<typeof PlatformSettingsSchema>;

export const PlatformDataV2Schema = z.object({
  schemaVersion: z.literal(2),
  platformName: z.string().default('恺皓资本资产平台'),
  snapshotDate: z.string().default(''),
  settings: PlatformSettingsSchema.default({
    defaultManagerName: '黄斐斐',
    managers: ['黄斐斐'],
    interestBasisDays: 365,
    manifestSalt: '',
  }),
  adminUsers: z.array(AdminUserV2Schema).default([]),
  investors: z.array(InvestorV2Schema).default([]),
  products: z.array(ProductV2Schema).default([]),
  interestRecords: z.array(InterestRecordSchema).default([]),
  commissionRecords: z.array(CommissionRecordSchema).default([]),
  profitRecords: z.array(ProfitRecordSchema).default([]),
  benchmarks: BenchmarkSeriesSchema.default({
    csi1000: [],
    cta: [],
    citicComposite: [],
    zhongtaiComposite: [],
  }),
});
export type PlatformDataV2 = z.infer<typeof PlatformDataV2Schema>;

/** 单个投资者加密分片（解密后只含该投资者本人数据与所持有产品） */
export const InvestorSliceV2Schema = z.object({
  schemaVersion: z.literal(2),
  platformName: z.string(),
  snapshotDate: z.string(),
  investor: InvestorV2Schema,
  products: z.array(ProductV2Schema),
  interestRecords: z.array(InterestRecordSchema),
  profitRecords: z.array(ProfitRecordSchema),
  commissionRecords: z.array(CommissionRecordSchema).default([]),
  benchmarks: BenchmarkSeriesSchema,
});
export type InvestorSliceV2 = z.infer<typeof InvestorSliceV2Schema>;

/** 公网加密清单 manifest.json（不含任何明文姓名、用户名或财务数值） */
export const VaultManifestSlotSchema = z.object({
  lookupHash: z.string().min(1),
  role: z.enum(['investor', 'admin']),
  slotId: z.string().min(1),
  file: z.string().min(1),
});
export type VaultManifestSlot = z.infer<typeof VaultManifestSlotSchema>;

export const VaultManifestV2Schema = z.object({
  schemaVersion: z.literal(2),
  platformName: z.string(),
  snapshotDate: z.string(),
  updatedAt: z.string(),
  manifestSalt: z.string().min(1),
  kdf: z.object({
    algorithm: z.literal('PBKDF2'),
    hash: z.literal('SHA-256'),
    iterations: z.number().int().positive(),
  }),
  slots: z.array(VaultManifestSlotSchema),
});
export type VaultManifestV2 = z.infer<typeof VaultManifestV2Schema>;

export const EncryptedVaultFileV2Schema = z.object({
  schemaVersion: z.literal(2),
  slotId: z.string().min(1),
  role: z.enum(['investor', 'admin']),
  kdf: z.object({
    algorithm: z.literal('PBKDF2'),
    hash: z.literal('SHA-256'),
    iterations: z.number().int().positive(),
    input: VaultKdfInputSchema.optional(),
  }),
  saltB64: z.string().min(1),
  wrappedDekIvB64: z.string().min(1),
  wrappedDekB64: z.string().min(1),
  payloadIvB64: z.string().min(1),
  payloadB64: z.string().min(1),
});
export type EncryptedVaultFileV2 = z.infer<typeof EncryptedVaultFileV2Schema>;

/* ── 旧版 v1 latest.json 自动升级到 v2 ── */

function inferCategory(name: string, id: string): AssetCategory {
  if (id === 'NINE-01' || id === 'NINE-02' || id === 'NINE-03' || name.includes('股票') || name.includes('股')) {
    return 'equity';
  }
  if (name.includes('基金')) return 'fund';
  if (name.includes('期货')) return 'futures';
  if (name.includes('债')) return 'bond';
  if (name.includes('黄金') || name.includes('原油')) return 'commodity';
  if (name.includes('REIT')) return 'reit';
  if (name.includes('现金')) return 'cash';
  return 'other';
}

function inferBenchmark(name: string, demo: boolean): BenchmarkId | null {
  if (demo) return 'hs300';
  if (name === '期货') return 'cta';
  if (name === '股票' || name === '基金') return 'csi1000';
  return null;
}

function inferPhases(name: string, demo: boolean): ProductPhase[] {
  if (!demo && name === '期货') {
    return [
      {
        id: 'phase2',
        label: '第二阶段 (5月5日起)',
        labelHant: '第二階段 (5月5日起)',
        labelEn: 'Phase 2 (From May 5)',
        startDate: '2026-05-05',
      },
      {
        id: 'phase1',
        label: '第一阶段 (5月5日前)',
        labelHant: '第一階段 (5月5日前)',
        labelEn: 'Phase 1 (Before May 5)',
        endDate: '2026-05-04',
      },
    ];
  }
  return [];
}

export function resolveInvestorRole(investor: Pick<InvestorV2, 'id' | 'name' | 'demo' | 'fixedRate' | 'investorRole'>): InvestorRole {
  if (investor.demo) return 'demo';
  if (investor.investorRole) return investor.investorRole;
  if (investor.fixedRate != null && investor.fixedRate > 0) return 'fixed_protected';
  if (investor.id === '007' || investor.name === '总览' || investor.name === '總覽') return 'aggregate';
  return 'self';
}

function computeSimpleNavSeries(
  product: ProductV2
): Array<{ date: string; unitNav: number; poolShares: number }> {
  const txs = [...(product.transactions || [])].sort((a, b) => a.date.localeCompare(b.date));
  const vh = [...(product.valueHistory || [])].sort((a, b) => a.date.localeCompare(b.date));
  const cfByDate = new Map<string, number>();
  for (const t of txs) {
    cfByDate.set(t.date, (cfByDate.get(t.date) || 0) + (t.type === 'deposit' ? t.amount : -t.amount));
  }
  const valByDate = new Map<string, number>();
  for (const v of vh) valByDate.set(v.date, v.value);
  const allDates = Array.from(new Set([...cfByDate.keys(), ...valByDate.keys()])).sort((a, b) =>
    a.localeCompare(b)
  );
  const firstValDate = vh[0]?.date || null;
  let poolShares = 0;
  let currentUnitNav = 1.0;
  let hasSeen = false;
  const out: Array<{ date: string; unitNav: number; poolShares: number }> = [];

  for (const date of allDates) {
    const cf = cfByDate.get(date) || 0;
    const val = valByDate.get(date);
    if (val !== undefined && hasSeen && poolShares > 0) {
      const preFlowVal = val - cf;
      if (preFlowVal > 0) {
        currentUnitNav = preFlowVal / poolShares;
        poolShares = currentUnitNav > 0 ? val / currentUnitNav : 0;
      } else {
        const priceForCf = currentUnitNav > 0 ? currentUnitNav : 1.0;
        poolShares = Math.max(0, poolShares + cf / priceForCf);
        currentUnitNav = poolShares > 0 ? val / poolShares : currentUnitNav;
      }
      out.push({ date, unitNav: currentUnitNav, poolShares });
      continue;
    }
    if (cf !== 0) {
      const priceForCf = !hasSeen || (firstValDate && date <= firstValDate)
        ? 1.0
        : currentUnitNav > 0
          ? currentUnitNav
          : 1.0;
      poolShares = Math.max(0, poolShares + cf / priceForCf);
    }
    if (poolShares === 0 && val !== undefined && val > 0 && !hasSeen) {
      poolShares = val;
    }
    if (val !== undefined) {
      hasSeen = true;
      currentUnitNav = poolShares > 0 ? val / poolShares : currentUnitNav;
      out.push({ date, unitNav: currentUnitNav, poolShares });
    }
  }
  return out;
}

function lookupNavSeriesAtDate(series: Array<{ date: string; unitNav: number }>, date: string): number {
  let nav = 1.0;
  for (const pt of series) {
    if (pt.date > date) break;
    nav = pt.unitNav;
  }
  return nav > 0 ? nav : 1.0;
}

export function isV2Data(raw: unknown): raw is PlatformDataV2 {
  return (
    typeof raw === 'object' &&
    raw !== null &&
    (raw as Record<string, unknown>).schemaVersion === 2
  );
}

/**
 * 将旧版 data/latest.json (v1) 无损转换为 v2 结构：
 * - 产品补全 category / benchmarkId / phases / excludeFromRiskTotal
 * - 投资者 allocations 转为期初 unitNav=1.0 的份额建仓记录（保证切换日估值连续，后续申赎按实际单位净值折算份额）
 * - 保留原密码哈希至 legacyPasswordHash，供过渡期验证
 */
export function upgradeLegacyToV2(raw: Record<string, unknown>): PlatformDataV2 {
  if (isV2Data(raw)) {
    return PlatformDataV2Schema.parse(raw);
  }

  const snapshotDate =
    typeof raw.snapshotDate === 'string' && raw.snapshotDate
      ? raw.snapshotDate
      : new Date().toISOString().slice(0, 10);

  const rawProducts = Array.isArray(raw.products) ? (raw.products as Record<string, unknown>[]) : [];
  const products: ProductV2[] = rawProducts.map((p, idx) => {
    const id = String(p.id ?? `P-${idx + 1}`);
    const name = String(p.name ?? '');
    const demo = p.demo === true;
    const categoryParsed = AssetCategorySchema.safeParse(p.category);
    const category = categoryParsed.success ? categoryParsed.data : inferCategory(name, id);
    const benchmarkParsed = BenchmarkIdSchema.safeParse(p.benchmarkId);
    const benchmarkId = benchmarkParsed.success ? benchmarkParsed.data : inferBenchmark(name, demo);
    const rawPhases = Array.isArray(p.phases)
      ? p.phases
          .map((ph) => ProductPhaseSchema.safeParse(ph))
          .filter((r) => r.success)
          .map((r) => r.data)
      : [];
    const phases = rawPhases.length > 0 ? rawPhases : inferPhases(name, demo);
    const transactions = (Array.isArray(p.transactions) ? p.transactions : []).map(
      (tx: Record<string, unknown>, tIdx: number) => ({
        id: String(tx.id ?? `TX-${id}-${tIdx + 1}`),
        date: String(tx.date ?? snapshotDate),
        type: (tx.type === 'withdrawal' ? 'withdrawal' : 'deposit') as 'deposit' | 'withdrawal',
        amount: Number(tx.amount) || 0,
        note: String(tx.note ?? ''),
      })
    );
    const valueHistory = (Array.isArray(p.valueHistory) ? p.valueHistory : [])
      .map((vh: Record<string, unknown>) => ({
        date: String(vh.date ?? ''),
        value: Number(vh.value) || 0,
      }))
      .filter((vh) => vh.date)
      .sort((a, b) => a.date.localeCompare(b.date));

    const statusParsed = ProductStatusSchema.safeParse(p.status);
    const status = statusParsed.success ? statusParsed.data : 'active';
    const closedAt = typeof p.closedAt === 'string' && p.closedAt ? p.closedAt : null;
    const transitionParsed = p.transition ? ProductTransitionSchema.safeParse(p.transition) : null;
    const transition = transitionParsed?.success ? transitionParsed.data : null;

    const notionalNavHistory = Array.isArray(p.notionalNavHistory)
      ? (p.notionalNavHistory as Record<string, unknown>[])
          .map((vh) => ({
            date: String(vh.date ?? ''),
            value: Number(vh.value) || 0,
          }))
          .filter((vh) => vh.date && vh.value > 0)
          .sort((a, b) => a.date.localeCompare(b.date))
      : undefined;

    return {
      id,
      name,
      code: String(p.code ?? ''),
      platform: String(p.platform ?? ''),
      category,
      notes: String(p.notes ?? ''),
      createdAt: String(p.createdAt ?? snapshotDate),
      demo,
      excludeFromRiskTotal:
        typeof p.excludeFromRiskTotal === 'boolean' ? p.excludeFromRiskTotal : category === 'cash',
      benchmarkId,
      status,
      closedAt,
      transition,
      phases,
      transactions,
      valueHistory,
      ...(notionalNavHistory && notionalNavHistory.length > 0 ? { notionalNavHistory } : {}),
    };
  });

  const productById = new Map(products.map((p) => [p.id, p]));
  const navSeriesById = new Map<
    string,
    Array<{ date: string; unitNav: number; poolShares: number }>
  >();
  for (const p of products) {
    if (p.transition || p.phases.length >= 2) {
      navSeriesById.set(p.id, computeSimpleNavSeries(p));
      if (p.transition) {
        const tgt = productById.get(p.transition.targetProductId);
        if (tgt && !navSeriesById.has(tgt.id)) {
          navSeriesById.set(tgt.id, computeSimpleNavSeries(tgt));
        }
      }
    }
  }

  const rawInvestors = Array.isArray(raw.investors) ? (raw.investors as Record<string, unknown>[]) : [];
  const investors: InvestorV2[] = rawInvestors.map((inv, idx) => {
    const id = String(inv.id ?? String(idx + 1).padStart(3, '0'));
    const demo = inv.demo === true;
    const fundFlow: CashFlowItem[] = (Array.isArray(inv.fundFlow) ? inv.fundFlow : []).map(
      (ff: Record<string, unknown>, fIdx: number) => ({
        id: String(ff.id ?? `FF-${id}-${fIdx + 1}`),
        date: String(ff.date ?? inv.joinedAt ?? snapshotDate),
        type: (ff.type === 'withdrawal' ? 'withdrawal' : 'deposit') as 'deposit' | 'withdrawal',
        amount: Number(ff.amount) || 0,
        note: String(ff.note ?? ''),
      })
    );
    const earliestFlowDate =
      fundFlow.length > 0
        ? [...fundFlow].sort((a, b) => a.date.localeCompare(b.date))[0].date
        : String(inv.joinedAt ?? snapshotDate);

    const explicitLots = Array.isArray(inv.positionLots)
      ? (inv.positionLots as unknown[])
          .map((item) => PositionLotSchema.safeParse(item))
          .filter((r) => r.success)
          .map((r) => r.data)
      : [];

    const rawAllocs = Array.isArray(inv.allocations) ? (inv.allocations as Record<string, unknown>[]) : [];
    const positionLots: PositionLot[] = [...explicitLots];
    if (positionLots.length === 0) {
      rawAllocs.forEach((a, aIdx) => {
        const productId = typeof a.productId === 'string' ? a.productId : '';
        const amount = Number(a.amount) || 0;
        if (!productId || amount <= 0) return;
        const prod = productById.get(productId);
        const lotDate =
          demo && prod?.valueHistory?.[0]?.date
            ? prod.valueHistory[0].date
            : prod?.valueHistory?.[0]?.date || earliestFlowDate;

        // 若该产品存在跨阶段本金重设（如中信期货由阶段二 150万回落至 42.72万并开启阶段三保本合作），
        // 自动生成「原阶段建仓 -> 原阶段结算结转 -> 新阶段本金建仓」复式份额流水，保证当前阶段持仓成本与最新估值精确对齐且账目守恒
        const orderedPhases = !demo && prod
          ? [...prod.phases].sort((x, y) => (x.startDate || '').localeCompare(y.startDate || ''))
          : [];
        const latestPh = orderedPhases.length >= 2 ? orderedPhases[orderedPhases.length - 1] : null;
        const prevPh = orderedPhases.length >= 2 ? orderedPhases[orderedPhases.length - 2] : null;
        if (
          prod &&
          latestPh?.ownerPrincipal != null &&
          latestPh.ownerPrincipal > 0 &&
          latestPh.startDate &&
          prevPh?.ownerPrincipal != null &&
          prevPh.ownerPrincipal > 0 &&
          prevPh.endDate &&
          Math.abs(latestPh.ownerPrincipal - prevPh.ownerPrincipal) > 1
        ) {
          const series = navSeriesById.get(prod.id) || [];
          const scale = amount / prevPh.ownerPrincipal;
          const resetPrincipal = Number((latestPh.ownerPrincipal * scale).toFixed(2));
          const prevStartNav = lookupNavSeriesAtDate(series, prevPh.startDate || lotDate);
          const initShares = Number((amount / prevStartNav).toFixed(6));
          const activePoolShares =
            [...series].reverse().find((pt) => pt.poolShares > 0)?.poolShares ?? 0;
          const resetShares =
            activePoolShares > 0
              ? Number((activePoolShares * scale).toFixed(6))
              : Number(
                  (
                    resetPrincipal / lookupNavSeriesAtDate(series, latestPh.startDate)
                  ).toFixed(6)
                );
          const resetUnitNav = resetShares > 0 ? Number((resetPrincipal / resetShares).toFixed(6)) : 1.0;

          positionLots.push(
            {
              id: String(a.id || `LOT-${id}-${aIdx + 1}`),
              productId,
              date: prevPh.startDate || lotDate,
              type: 'subscribe',
              amount,
              unitNav: Number(prevStartNav.toFixed(6)),
              shares: initShares,
              note: `${prevPh.label} 原始建仓`,
            },
            {
              id: `LOT-${id}-PHASE-SETTLE-${prod.id}`,
              productId,
              date: prevPh.endDate,
              type: 'redeem',
              amount: resetPrincipal,
              unitNav: initShares > 0 ? Number((resetPrincipal / initShares).toFixed(6)) : 1.0,
              shares: initShares,
              note: `${prevPh.label} 结算结转至 ${latestPh.label}`,
            },
            {
              id: `LOT-${id}-PHASE-RESET-${prod.id}`,
              productId,
              date: latestPh.startDate,
              type: 'subscribe',
              amount: resetPrincipal,
              unitNav: resetUnitNav,
              shares: resetShares,
              note: `${latestPh.label} 保本新合作建仓`,
            }
          );

          // 若该分阶段产品后续清盘或转出至现金备用金 / 新策略，继续基于当前阶段份额生成原子转出与转入流水
          const phaseTr = prod.transition;
          if (phaseTr && phaseTr.tranches.length > 0) {
            const targetProd = productById.get(phaseTr.targetProductId);
            if (targetProd && scale > 0) {
              const tgtNavSeries = navSeriesById.get(targetProd.id) || [];
              let remainingShares = resetShares;

              phaseTr.tranches.forEach((tranche, tIdx) => {
                const trAmount = Number((tranche.amount * scale).toFixed(2));
                if (trAmount <= 0) return;
                const srcNav = lookupNavSeriesAtDate(series, tranche.date);
                const isFinalFull = phaseTr.mode === 'full' && tIdx === phaseTr.tranches.length - 1;
                const redeemShares = isFinalFull
                  ? remainingShares
                  : Math.min(remainingShares, trAmount / srcNav);
                remainingShares = Math.max(0, remainingShares - redeemShares);

                positionLots.push({
                  id: `LOT-${id}-TR-OUT-${prod.id}-${tIdx + 1}`,
                  productId: prod.id,
                  date: tranche.date,
                  type: 'redeem',
                  amount: trAmount,
                  unitNav: Number(srcNav.toFixed(6)),
                  shares: Number(redeemShares.toFixed(6)),
                  note:
                    tranche.note ||
                    `${phaseTr.mode === 'full' ? '清盘转出' : '减仓转出'} → ${targetProd.platform}·${targetProd.name}`,
                });

                const tgtNav = lookupNavSeriesAtDate(tgtNavSeries, tranche.date);
                positionLots.push({
                  id: `LOT-${id}-TR-IN-${targetProd.id}-${prod.id}-${tIdx + 1}`,
                  productId: targetProd.id,
                  date: tranche.date,
                  type: 'subscribe',
                  amount: trAmount,
                  unitNav: Number(tgtNav.toFixed(6)),
                  shares: Number((trAmount / tgtNav).toFixed(6)),
                  note:
                    targetProd.category === 'cash'
                      ? `由${prod.platform}·${prod.name}结清转入现金备用金`
                      : `由${prod.platform}·${prod.name}${phaseTr.mode === 'full' ? '清盘资金转投' : '减仓资金转投'}`,
                });
              });
            }
          }
          return;
        }

        positionLots.push({
          id: String(a.id || `LOT-${id}-${aIdx + 1}`),
          productId,
          date: lotDate,
          type: 'subscribe',
          amount,
          unitNav: 1.0,
          shares: amount,
          note: demo ? '九宫格等权建仓' : '期初份额建仓',
        });

        // 若该产品发生清盘或分批减仓转投新策略，按投资者原始持仓比例原子生成赎回 + 转投申购流水
        const tr = prod?.transition;
        if (!demo && prod && tr && tr.tranches.length > 0) {
          const targetProd = productById.get(tr.targetProductId);
          const basePool =
            tr.basePrincipal ||
            prod.transactions
              .filter((t) => t.type === 'deposit')
              .reduce((s, t) => s + t.amount, 0) ||
            amount;
          const scale = basePool > 0 ? amount / basePool : 0;
          if (targetProd && scale > 0) {
            const srcNavSeries = navSeriesById.get(prod.id) || [];
            const tgtNavSeries = navSeriesById.get(targetProd.id) || [];
            let remainingShares = amount;

            tr.tranches.forEach((tranche, tIdx) => {
              const trAmount = Number((tranche.amount * scale).toFixed(2));
              if (trAmount <= 0) return;
              const srcNav = lookupNavSeriesAtDate(srcNavSeries, tranche.date);
              const isFinalFull = tr.mode === 'full' && tIdx === tr.tranches.length - 1;
              const redeemShares = isFinalFull
                ? remainingShares
                : Math.min(remainingShares, trAmount / srcNav);
              remainingShares = Math.max(0, remainingShares - redeemShares);

              positionLots.push({
                id: `LOT-${id}-TR-OUT-${prod.id}-${tIdx + 1}`,
                productId: prod.id,
                date: tranche.date,
                type: 'redeem',
                amount: trAmount,
                unitNav: Number(srcNav.toFixed(6)),
                shares: Number(redeemShares.toFixed(6)),
                note:
                  tranche.note ||
                  `${tr.mode === 'full' ? '清盘赎回' : '减仓转出'} → ${targetProd.platform}·${targetProd.name}`,
              });

              const tgtNav = lookupNavSeriesAtDate(tgtNavSeries, tranche.date);
              positionLots.push({
                id: `LOT-${id}-TR-IN-${targetProd.id}-${prod.id}-${tIdx + 1}`,
                productId: targetProd.id,
                date: tranche.date,
                type: 'subscribe',
                amount: trAmount,
                unitNav: Number(tgtNav.toFixed(6)),
                shares: Number((trAmount / tgtNav).toFixed(6)),
                note: `由${prod.platform}·${prod.name}${tr.mode === 'full' ? '清盘资金转投' : '减仓资金转投'}`,
              });
            });
          }
        }
      });
    }

    const notices: NoticeItem[] = (Array.isArray(inv.notices) ? inv.notices : []).map(
      (n: Record<string, unknown>, nIdx: number) => ({
        id: String(n.id ?? `NTC-${id}-${nIdx + 1}`),
        date: String(n.date ?? snapshotDate),
        title: String(n.title ?? ''),
        detail: String(n.detail ?? ''),
      })
    );

    const fixedRate = typeof inv.fixedRate === 'number' ? inv.fixedRate : null;
    const roleParsed = InvestorRoleSchema.safeParse(inv.investorRole);
    const investorRole = roleParsed.success
      ? roleParsed.data
      : resolveInvestorRole({ id, name: String(inv.name ?? ''), demo, fixedRate });

    return {
      id,
      name: String(inv.name ?? ''),
      usernames: Array.isArray(inv.usernames) ? inv.usernames.map(String) : [],
      legacyPasswordHash: String(inv.password ?? ''),
      vault: null,
      joinedAt: String(inv.joinedAt ?? earliestFlowDate),
      lastReview: String(inv.lastReview ?? snapshotDate),
      fixedRate,
      rateUpdatedAt: typeof inv.rateUpdatedAt === 'string' ? inv.rateUpdatedAt : null,
      investorRole,
      principalProtected:
        typeof inv.principalProtected === 'boolean'
          ? inv.principalProtected
          : investorRole === 'fixed_protected',
      demo,
      fundFlow,
      positionLots,
      notices,
    };
  });

  const rawAdmins = Array.isArray(raw.adminUsers) ? (raw.adminUsers as Record<string, unknown>[]) : [];
  const adminUsers: AdminUserV2[] = rawAdmins.map((a, idx) => ({
    id: String(a.id ?? `ADM-${idx + 1}`),
    username: String(a.username ?? a.id ?? 'admin'),
    usernames: Array.isArray(a.usernames) ? a.usernames.map(String) : [],
    name: String(a.name ?? '管理员'),
    legacyPasswordHash: String(a.password ?? ''),
    vault: null,
  }));

  const interestRecords: InterestRecord[] = (
    Array.isArray(raw.interestRecords) ? (raw.interestRecords as Record<string, unknown>[]) : []
  ).map((r, idx) => ({
    id: String(r.id ?? `INT-${idx + 1}`),
    investorId: String(r.investorId ?? ''),
    date: String(r.date ?? snapshotDate),
    platform: String(r.platform ?? ''),
    amount: Number(r.amount) || 0,
    note: String(r.note ?? ''),
    ...(r.excludeFromInterest === true ? { excludeFromInterest: true } : {}),
  }));

  const commissionRecords: CommissionRecord[] = (
    Array.isArray(raw.commissionRecords) ? (raw.commissionRecords as Record<string, unknown>[]) : []
  ).map((r, idx) => ({
    id: String(r.id ?? `COM-${idx + 1}`),
    managerName: String(r.managerName ?? '黄斐斐'),
    date: String(r.date ?? snapshotDate),
    platform: String(r.platform ?? ''),
    amount: Number(r.amount) || 0,
    note: String(r.note ?? ''),
    ...(typeof r.productId === 'string' && r.productId ? { productId: r.productId } : {}),
    ...(typeof r.phaseId === 'string' && r.phaseId ? { phaseId: r.phaseId } : {}),
  }));

  const profitRecords: ProfitRecord[] = (
    Array.isArray(raw.profitRecords) ? (raw.profitRecords as Record<string, unknown>[]) : []
  ).map((r, idx) => ({
    id: String(r.id ?? `PROF-${idx + 1}`),
    productId: String(r.productId ?? ''),
    date: String(r.date ?? snapshotDate),
    amount: Number(r.amount) || 0,
    note: String(r.note ?? ''),
    ...(typeof r.phaseId === 'string' && r.phaseId ? { phaseId: r.phaseId } : {}),
  }));

  const managers = Array.from(
    new Set([
      '黄斐斐',
      ...commissionRecords.map((c) => c.managerName).filter(Boolean),
    ])
  );

  const parseSeries = (src: unknown) =>
    (Array.isArray(src) ? (src as Record<string, unknown>[]) : [])
      .map((p) => ({ date: String(p.date ?? ''), value: Number(p.value) || 0 }))
      .filter((p) => p.date)
      .sort((a, b) => a.date.localeCompare(b.date));

  const csi1000 = parseSeries(raw.csi1000Data);
  const cta = parseSeries(raw.ctaNavData);
  const citicComposite = parseSeries(raw.citicCompositeData);
  const zhongtaiComposite = parseSeries(raw.zhongtaiCompositeData);

  return {
    schemaVersion: 2,
    platformName: String(raw.platformName ?? '恺皓资本资产平台'),
    snapshotDate,
    settings: {
      defaultManagerName: managers[0] || '黄斐斐',
      managers,
      interestBasisDays: 365,
      manifestSalt: '',
    },
    adminUsers,
    investors,
    products,
    interestRecords,
    commissionRecords,
    profitRecords,
    benchmarks: { csi1000, cta, citicComposite, zhongtaiComposite },
  };
}
