import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decryptJsonWithDek } from '../src/core/crypto';
import {
  EncryptedVaultFileV2Schema,
  PlatformDataV2Schema,
  VaultManifestV2Schema,
  type VaultEnrollment,
} from '../src/core/schema';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');
const localDir = path.join(repoRoot, 'platform', '.local');
const vaultKeysCachePath = path.join(localDir, 'vault-keys.json');
const configPath = path.join(localDir, 'daily-report-config.json');
const defaultArchiveRoot =
  '/Users/qjh/Library/Mobile Documents/com~apple~CloudDocs/QI JUNHAO/投资/投资日报与周报';

interface VaultKeysCache {
  manifestSalt: string;
  admins: Record<string, { legacyHash: string; vault: VaultEnrollment }>;
  investors: Record<string, { legacyHash: string; vault: VaultEnrollment }>;
}

interface LocalDailyConfig {
  dailyInvestorIds: string[];
  includeFridayWeekly: boolean;
  sendTime: string;
  language: 'zh' | 'zh-hant' | 'en';
  wechatTarget: string;
  wecomWebhookUrl: string;
  archiveRoot: string;
  updatedAt?: string;
}

function readGitFile(refPath: string): string | null {
  try {
    return execFileSync('git', ['show', refPath], {
      cwd: repoRoot,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    return null;
  }
}

async function main() {
  const skipFetch = process.argv.includes('--no-fetch');
  const force = process.argv.includes('--force');

  if (!fs.existsSync(vaultKeysCachePath)) {
    console.log(
      `REPORT_CONFIG_SYNC_JSON=${JSON.stringify({ updated: false, reason: 'no_vault_keys' })}`
    );
    return;
  }

  if (!skipFetch) {
    try {
      execFileSync('git', ['-c', 'http.version=HTTP/1.1', 'fetch', 'origin', 'main'], {
        cwd: repoRoot,
        stdio: 'pipe',
        timeout: 25_000,
      });
    } catch (err) {
      console.warn(
        '[report-config:sync] git fetch origin main failed, falling back to local vault:',
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  const manifestRaw =
    (!skipFetch ? readGitFile('origin/main:data/vault/manifest.json') : null) ||
    (fs.existsSync(path.join(repoRoot, 'data', 'vault', 'manifest.json'))
      ? fs.readFileSync(path.join(repoRoot, 'data', 'vault', 'manifest.json'), 'utf-8')
      : null);

  if (!manifestRaw) {
    console.log(
      `REPORT_CONFIG_SYNC_JSON=${JSON.stringify({ updated: false, reason: 'no_manifest' })}`
    );
    return;
  }

  const manifest = VaultManifestV2Schema.parse(JSON.parse(manifestRaw));
  const adminSlot = manifest.slots.find((s) => s.role === 'admin');
  if (!adminSlot) {
    console.log(
      `REPORT_CONFIG_SYNC_JSON=${JSON.stringify({ updated: false, reason: 'no_admin_slot' })}`
    );
    return;
  }

  const keys = JSON.parse(fs.readFileSync(vaultKeysCachePath, 'utf-8')) as VaultKeysCache;
  const adminEntry = Object.values(keys.admins || {}).find(
    (entry) => entry?.vault?.slotId === adminSlot.slotId
  );
  if (!adminEntry?.vault?.dekB64) {
    console.log(
      `REPORT_CONFIG_SYNC_JSON=${JSON.stringify({ updated: false, reason: 'no_matching_dek' })}`
    );
    return;
  }

  const encRaw =
    (!skipFetch ? readGitFile(`origin/main:data/vault/${adminSlot.file}`) : null) ||
    (fs.existsSync(path.join(repoRoot, 'data', 'vault', adminSlot.file))
      ? fs.readFileSync(path.join(repoRoot, 'data', 'vault', adminSlot.file), 'utf-8')
      : null);

  if (!encRaw) {
    console.log(
      `REPORT_CONFIG_SYNC_JSON=${JSON.stringify({ updated: false, reason: 'no_admin_file' })}`
    );
    return;
  }

  const encFile = EncryptedVaultFileV2Schema.parse(JSON.parse(encRaw));
  const decrypted = await decryptJsonWithDek(
    adminEntry.vault.dekB64,
    encFile.payloadIvB64,
    encFile.payloadB64
  );
  const remoteData = PlatformDataV2Schema.parse(decrypted);
  const remoteSubs = remoteData.settings.reportSubscriptions;

  if (!remoteSubs) {
    console.log(
      `REPORT_CONFIG_SYNC_JSON=${JSON.stringify({ updated: false, reason: 'no_remote_subs' })}`
    );
    return;
  }

  const remoteUpdatedAt = remoteSubs.updatedAt || manifest.updatedAt;
  const existingLocal: Partial<LocalDailyConfig> = fs.existsSync(configPath)
    ? (JSON.parse(fs.readFileSync(configPath, 'utf-8')) as Partial<LocalDailyConfig>)
    : {};

  const localUpdatedAt = existingLocal.updatedAt || '';
  if (!force && localUpdatedAt && remoteUpdatedAt && localUpdatedAt >= remoteUpdatedAt) {
    console.log(
      `REPORT_CONFIG_SYNC_JSON=${JSON.stringify({
        updated: false,
        reason: 'local_up_to_date',
        localUpdatedAt,
        remoteUpdatedAt,
      })}`
    );
    return;
  }

  const merged: LocalDailyConfig = {
    dailyInvestorIds: remoteSubs.dailyInvestorIds,
    includeFridayWeekly: remoteSubs.includeFridayWeekly,
    sendTime: remoteSubs.sendTime || existingLocal.sendTime || '19:00',
    language: remoteSubs.language || existingLocal.language || 'zh',
    wechatTarget: existingLocal.wechatTarget || 'weixin',
    wecomWebhookUrl: existingLocal.wecomWebhookUrl || '',
    archiveRoot: existingLocal.archiveRoot || defaultArchiveRoot,
    updatedAt: remoteUpdatedAt,
  };

  fs.mkdirSync(localDir, { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(merged, null, 2) + '\n', 'utf-8');
  console.log(
    `[report-config:sync] Updated ${configPath} from GitHub vault (${merged.dailyInvestorIds.join(', ') || 'none'}, updatedAt=${remoteUpdatedAt}).`
  );
  console.log(
    `REPORT_CONFIG_SYNC_JSON=${JSON.stringify({
      updated: true,
      dailyInvestorIds: merged.dailyInvestorIds,
      includeFridayWeekly: merged.includeFridayWeekly,
      language: merged.language,
      updatedAt: remoteUpdatedAt,
    })}`
  );
}

main().catch((err) => {
  console.error('[report-config:sync] Error:', err);
  process.exit(1);
});
