import JSZip from 'jszip';
import {
  DEFAULT_KDF_ITERATIONS,
  bytesToHex,
  computeLookupHash,
  decryptEnvelopeWithPassword,
  decryptJsonWithDek,
  encryptJsonWithDek,
  randomBytes,
} from './crypto';
import {
  EncryptedVaultFileV2Schema,
  InvestorSliceV2Schema,
  PlatformDataV2Schema,
  VaultManifestV2Schema,
  type EncryptedVaultFileV2,
  type InvestorSliceV2,
  type InvestorV2,
  type PlatformDataV2,
  type VaultManifestSlot,
  type VaultManifestV2,
} from './schema';

export interface VaultReleaseBundle {
  manifest: VaultManifestV2;
  files: Record<string, EncryptedVaultFileV2>;
  demoData: InvestorSliceV2 | null;
  enrolledCount: number;
  pendingCount: number;
}

/** 为指定投资者构造最小权限数据分片（仅含本人资料、所持产品、个人利息与基准指数） */
export function buildInvestorSlice(data: PlatformDataV2, investor: InvestorV2): InvestorSliceV2 {
  const heldIds = new Set(investor.positionLots.map((l) => l.productId));
  // 若所持有产品发生策略转投，连带纳入目标产品以展示完整资金去向
  for (const p of data.products) {
    if (heldIds.has(p.id) && p.transition?.targetProductId) {
      heldIds.add(p.transition.targetProductId);
    }
  }
  // 演示账户需要 NINE-01 作为沪深300基准
  if (investor.demo) {
    heldIds.add('NINE-01');
  }
  const products = data.products.filter((p) => heldIds.has(p.id));
  const interestRecords = data.interestRecords.filter((r) => r.investorId === investor.id);
  const profitRecords = data.profitRecords.filter((r) => heldIds.has(r.productId));
  const commissionRecords = data.commissionRecords.filter((r) =>
    heldIds.has(r.productId || 'NEW-1776613360355')
  );

  // 清除敏感内部字段，仅保留该投资者前端展示所需信息
  const cleanInvestor: InvestorV2 = {
    ...investor,
    legacyPasswordHash: '',
    vault: null,
  };

  return {
    schemaVersion: 2,
    platformName: data.platformName,
    snapshotDate: investor.demo ? investor.lastReview || data.snapshotDate : data.snapshotDate,
    investor: cleanInvestor,
    products,
    interestRecords,
    profitRecords,
    commissionRecords,
    benchmarks: data.benchmarks,
  };
}

/** 提取公开演示数据包 data/demo.json */
export function extractDemoSlice(data: PlatformDataV2): InvestorSliceV2 | null {
  const demoInvestor = data.investors.find((i) => i.demo);
  if (!demoInvestor) return null;
  return buildInvestorSlice(data, demoInvestor);
}

/** 生成完整加密发布包（manifest.json + admin_*.enc.json + inv_*.enc.json + demo.json） */
export async function buildVaultReleaseBundle(
  data: PlatformDataV2,
  iterations = DEFAULT_KDF_ITERATIONS
): Promise<VaultReleaseBundle> {
  const manifestSalt = data.settings.manifestSalt || bytesToHex(randomBytes(16));
  const dataWithSalt: PlatformDataV2 = {
    ...data,
    settings: {
      ...data.settings,
      manifestSalt,
    },
  };

  const slots: VaultManifestSlot[] = [];
  const files: Record<string, EncryptedVaultFileV2> = {};
  let enrolledCount = 0;
  let pendingCount = 0;

  // 1. 加密每个已配置 Vault 的管理员主库
  for (const admin of dataWithSalt.adminUsers) {
    if (!admin.vault) {
      pendingCount++;
      continue;
    }
    enrolledCount++;
    const fileName = `admin_${admin.vault.slotId}.enc.json`;
    const { payloadIvB64, payloadB64 } = await encryptJsonWithDek(admin.vault.dekB64, dataWithSalt);
    files[fileName] = {
      schemaVersion: 2,
      slotId: admin.vault.slotId,
      role: 'admin',
      kdf: {
        algorithm: 'PBKDF2',
        hash: 'SHA-256',
        iterations,
        ...(admin.vault.kdfInput === 'sha256-hex' ? { input: 'sha256-hex' as const } : {}),
      },
      saltB64: admin.vault.saltB64,
      wrappedDekIvB64: admin.vault.wrappedDekIvB64,
      wrappedDekB64: admin.vault.wrappedDekB64,
      payloadIvB64,
      payloadB64,
    };

    const identifiers = Array.from(
      new Set([admin.username, admin.id, ...(admin.usernames || [])].filter(Boolean))
    );
    for (const ident of identifiers) {
      slots.push({
        lookupHash: await computeLookupHash('admin', ident, manifestSalt),
        role: 'admin',
        slotId: admin.vault.slotId,
        file: fileName,
      });
    }
  }

  // 2. 加密每个已配置 Vault 的真实投资者分片
  for (const inv of dataWithSalt.investors) {
    if (inv.demo) continue;
    if (!inv.vault) {
      pendingCount++;
      continue;
    }
    enrolledCount++;
    const slice = buildInvestorSlice(dataWithSalt, inv);
    const fileName = `inv_${inv.vault.slotId}.enc.json`;
    const { payloadIvB64, payloadB64 } = await encryptJsonWithDek(inv.vault.dekB64, slice);
    files[fileName] = {
      schemaVersion: 2,
      slotId: inv.vault.slotId,
      role: 'investor',
      kdf: {
        algorithm: 'PBKDF2',
        hash: 'SHA-256',
        iterations,
        ...(inv.vault.kdfInput === 'sha256-hex' ? { input: 'sha256-hex' as const } : {}),
      },
      saltB64: inv.vault.saltB64,
      wrappedDekIvB64: inv.vault.wrappedDekIvB64,
      wrappedDekB64: inv.vault.wrappedDekB64,
      payloadIvB64,
      payloadB64,
    };

    const identifiers = Array.from(new Set([inv.name, inv.id, ...(inv.usernames || [])].filter(Boolean)));
    for (const ident of identifiers) {
      slots.push({
        lookupHash: await computeLookupHash('investor', ident, manifestSalt),
        role: 'investor',
        slotId: inv.vault.slotId,
        file: fileName,
      });
    }
  }

  const manifest: VaultManifestV2 = {
    schemaVersion: 2,
    platformName: dataWithSalt.platformName,
    snapshotDate: dataWithSalt.snapshotDate,
    updatedAt: new Date().toISOString(),
    manifestSalt,
    kdf: { algorithm: 'PBKDF2', hash: 'SHA-256', iterations },
    slots,
  };

  return {
    manifest,
    files,
    demoData: extractDemoSlice(dataWithSalt),
    enrolledCount,
    pendingCount,
  };
}

/** 打包为可直接解压覆盖到仓库 data/ 目录的 ZIP Blob */
export async function exportVaultReleaseZip(
  data: PlatformDataV2,
  iterations = DEFAULT_KDF_ITERATIONS
): Promise<{ blob: Blob; bundle: VaultReleaseBundle }> {
  const bundle = await buildVaultReleaseBundle(data, iterations);
  const zip = new JSZip();
  const vaultFolder = zip.folder('vault');
  if (!vaultFolder) throw new Error('无法创建 ZIP 目录');

  vaultFolder.file('manifest.json', JSON.stringify(bundle.manifest, null, 2));
  for (const [fileName, content] of Object.entries(bundle.files)) {
    vaultFolder.file(fileName, JSON.stringify(content));
  }
  if (bundle.demoData) {
    zip.file('demo.json', JSON.stringify(bundle.demoData));
  }

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  return { blob, bundle };
}

export type VaultUnlockResult =
  | { role: 'admin'; data: PlatformDataV2; slotId: string; file: string; dekB64: string }
  | { role: 'investor'; slice: InvestorSliceV2; slotId: string; file: string; dekB64: string };

/** 在客户端按用户名指纹匹配并解密对应用户的 Vault 文件 */
export async function unlockVaultFromManifest(params: {
  manifest: VaultManifestV2;
  role: 'investor' | 'admin';
  identifier: string;
  password: string;
  fetchVaultFile: (fileName: string) => Promise<unknown>;
}): Promise<VaultUnlockResult | null> {
  const manifest = VaultManifestV2Schema.parse(params.manifest);
  const hash = await computeLookupHash(params.role, params.identifier, manifest.manifestSalt);
  const slot = manifest.slots.find((s) => s.role === params.role && s.lookupHash === hash);
  if (!slot) return null;

  const rawFile = await params.fetchVaultFile(slot.file);
  const encFile = EncryptedVaultFileV2Schema.parse(rawFile);

  const { dekB64, payload } = await decryptEnvelopeWithPassword({
    password: params.password,
    saltB64: encFile.saltB64,
    wrappedDekIvB64: encFile.wrappedDekIvB64,
    wrappedDekB64: encFile.wrappedDekB64,
    payloadIvB64: encFile.payloadIvB64,
    payloadB64: encFile.payloadB64,
    iterations: encFile.kdf.iterations,
    kdfInput: encFile.kdf.input,
  });

  if (encFile.role === 'admin') {
    const parsed = PlatformDataV2Schema.parse(payload);
    return { role: 'admin', data: parsed, slotId: encFile.slotId, file: slot.file, dekB64 };
  }
  const slice = InvestorSliceV2Schema.parse(payload);
  return { role: 'investor', slice, slotId: encFile.slotId, file: slot.file, dekB64 };
}

/** 使用当前标签页暂存的 DEK 重新拉取并解密最新远端加密分片（刷新页面保持登录且获取最新数据） */
export async function unlockVaultFileWithDek(params: {
  role: 'investor' | 'admin';
  file: string;
  dekB64: string;
  fetchVaultFile: (fileName: string) => Promise<unknown>;
}): Promise<VaultUnlockResult> {
  const rawFile = await params.fetchVaultFile(params.file);
  const encFile = EncryptedVaultFileV2Schema.parse(rawFile);
  if (encFile.role !== params.role) {
    throw new Error('Vault role mismatch');
  }
  const payload = await decryptJsonWithDek(
    params.dekB64,
    encFile.payloadIvB64,
    encFile.payloadB64
  );
  if (encFile.role === 'admin') {
    const parsed = PlatformDataV2Schema.parse(payload);
    return {
      role: 'admin',
      data: parsed,
      slotId: encFile.slotId,
      file: params.file,
      dekB64: params.dekB64,
    };
  }
  const slice = InvestorSliceV2Schema.parse(payload);
  return {
    role: 'investor',
    slice,
    slotId: encFile.slotId,
    file: params.file,
    dekB64: params.dekB64,
  };
}
