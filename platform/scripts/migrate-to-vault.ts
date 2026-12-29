import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  bytesToHex,
  createVaultEnrollmentFromSha256Hash,
  decryptJsonWithDek,
  randomBytes,
} from '../src/core/crypto';
import {
  EncryptedVaultFileV2Schema,
  InvestorSliceV2Schema,
  PlatformDataV2Schema,
  VaultManifestV2Schema,
  upgradeLegacyToV2,
} from '../src/core/schema';
import { buildVaultReleaseBundle } from '../src/core/vault';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');
const dataDir = path.join(repoRoot, 'data');
const vaultDir = path.join(dataDir, 'vault');
const legacyPath = path.join(dataDir, 'latest.json');
const localDir = path.join(repoRoot, 'platform', '.local');
const localBackupPath = path.join(localDir, 'latest.backup.json');

async function main() {
  const sourcePath = fs.existsSync(legacyPath)
    ? legacyPath
    : fs.existsSync(localBackupPath)
      ? localBackupPath
      : null;

  if (!sourcePath) {
    throw new Error('未找到 data/latest.json 或 platform/.local/latest.backup.json，无法生成加密分片。');
  }

  const rawText = fs.readFileSync(sourcePath, 'utf-8');
  const rawJson = JSON.parse(rawText) as Record<string, unknown>;

  // 1. 先保存 gitignored 本地源备份（绝不随 git 提交或部署）
  fs.mkdirSync(localDir, { recursive: true });
  if (sourcePath !== localBackupPath) {
    fs.writeFileSync(localBackupPath, rawText, 'utf-8');
    console.log(`[vault:migrate] Saved gitignored local backup -> ${localBackupPath}`);
  }

  // 2. 使用与前端完全一致的升级内核转换为 v2 数据结构
  const v2 = upgradeLegacyToV2(rawJson);

  // 3. 为所有尚未封装 Vault 的真实账号按既有 SHA-256 哈希一次性封装 PBKDF2(210k) + AES-256-GCM 信封
  for (const admin of v2.adminUsers) {
    if (!admin.vault) {
      if (!admin.legacyPasswordHash) {
        throw new Error(`Admin ${admin.id} 缺少密码哈希，无法封装加密分片`);
      }
      const slotId = `adm-${bytesToHex(randomBytes(6))}`;
      admin.vault = await createVaultEnrollmentFromSha256Hash(slotId, admin.legacyPasswordHash);
    }
  }

  for (const inv of v2.investors) {
    if (inv.demo) continue;
    if (!inv.vault) {
      if (!inv.legacyPasswordHash) {
        throw new Error(`Investor ${inv.id} (${inv.name}) 缺少密码哈希，无法封装加密分片`);
      }
      const slotId = `inv-${bytesToHex(randomBytes(6))}`;
      inv.vault = await createVaultEnrollmentFromSha256Hash(slotId, inv.legacyPasswordHash);
    }
  }

  // 4. 构建完整分人加密发布包
  const bundle = await buildVaultReleaseBundle(v2);
  if (bundle.pendingCount !== 0) {
    throw new Error(`仍有 ${bundle.pendingCount} 个账号未完成加密封装`);
  }

  // 5. 写入 data/vault/ 与刷新 data/demo.json
  fs.rmSync(vaultDir, { recursive: true, force: true });
  fs.mkdirSync(vaultDir, { recursive: true });

  const manifestText = JSON.stringify(bundle.manifest, null, 2);
  fs.writeFileSync(path.join(vaultDir, 'manifest.json'), manifestText, 'utf-8');

  for (const [fileName, encPayload] of Object.entries(bundle.files)) {
    fs.writeFileSync(path.join(vaultDir, fileName), JSON.stringify(encPayload), 'utf-8');
  }

  if (bundle.demoData) {
    fs.writeFileSync(path.join(dataDir, 'demo.json'), JSON.stringify(bundle.demoData), 'utf-8');
  }

  // 6. 自检：逐项校验 schema、明文零泄露、DEK 可完整解密回原始结构
  const parsedManifest = VaultManifestV2Schema.parse(
    JSON.parse(fs.readFileSync(path.join(vaultDir, 'manifest.json'), 'utf-8'))
  );
  const sensitiveNames = ['妈妈', '爸爸', '奶奶', '戚俊皓', '布偶7', '总览', 'kitty', 'Wilson'];
  for (const name of sensitiveNames) {
    if (manifestText.includes(name)) {
      throw new Error(`安全校验失败：manifest.json 中意外包含明文标识符 "${name}"`);
    }
  }

  const dekBySlot = new Map<string, string>();
  for (const a of v2.adminUsers) if (a.vault) dekBySlot.set(a.vault.slotId, a.vault.dekB64);
  for (const i of v2.investors) if (i.vault) dekBySlot.set(i.vault.slotId, i.vault.dekB64);

  for (const [fileName] of Object.entries(bundle.files)) {
    const rawFile = JSON.parse(fs.readFileSync(path.join(vaultDir, fileName), 'utf-8'));
    const encFile = EncryptedVaultFileV2Schema.parse(rawFile);
    const dek = dekBySlot.get(encFile.slotId);
    if (!dek) throw new Error(`Missing DEK for ${encFile.slotId}`);
    const decrypted = await decryptJsonWithDek(dek, encFile.payloadIvB64, encFile.payloadB64);
    if (encFile.role === 'admin') {
      PlatformDataV2Schema.parse(decrypted);
    } else {
      InvestorSliceV2Schema.parse(decrypted);
    }
  }

  // 7. 验证全部通过后再移除线上目录中的明文 data/latest.json
  if (fs.existsSync(legacyPath)) {
    fs.unlinkSync(legacyPath);
    console.log(`[vault:migrate] Removed plaintext ${legacyPath}`);
  }

  console.log(
    `[vault:migrate] Success! Enrolled ${bundle.enrolledCount} accounts (${Object.keys(bundle.files).length} encrypted files, ${parsedManifest.slots.length} lookup hashes).`
  );
}

main().catch((err) => {
  console.error('[vault:migrate] Failed:', err);
  process.exit(1);
});
