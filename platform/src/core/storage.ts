import { sha256Hex } from './crypto';
import {
  InvestorSliceV2Schema,
  PlatformDataV2Schema,
  VaultManifestV2Schema,
  upgradeLegacyToV2,
  type InvestorSliceV2,
  type PlatformDataV2,
  type VaultManifestV2,
} from './schema';
import { buildInvestorSlice, unlockVaultFileWithDek, unlockVaultFromManifest } from './vault';

export const ADMIN_DRAFT_KEY = 'kh-v2-admin-draft';
export const SESSION_KEY = 'kh-v2-session';
export const ATTEMPTS_KEY = 'kh-v2-login-attempts';

export type SecurityMode = 'vault' | 'transition' | 'demo';

export interface ActiveSession {
  role: 'admin' | 'investor';
  userId: string;
  displayName: string;
  securityMode: SecurityMode;
  isDemo?: boolean;
  isAdminPreview?: boolean;
  adminSnapshot?: { userId: string; displayName: string; securityMode: SecurityMode };
}

export interface SiteBootStatus {
  hasVaultManifest: boolean;
  vaultManifest: VaultManifestV2 | null;
  hasLegacyPlaintext: boolean;
  hasDemoData: boolean;
  snapshotDate: string;
  platformName: string;
}

function cacheBust(url: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_t=${Date.now()}`;
}

async function fetchJsonSafe(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(cacheBust(url), { cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/** 启动时探测静态部署环境（仅探测 manifest / demo，不主动拉取旧版明文 latest.json） */
export async function probeSiteStatus(): Promise<SiteBootStatus> {
  const [rawManifest, rawDemo] = await Promise.all([
    fetchJsonSafe('./data/vault/manifest.json'),
    fetchJsonSafe('./data/demo.json'),
  ]);

  let vaultManifest: VaultManifestV2 | null = null;
  if (rawManifest) {
    const parsed = VaultManifestV2Schema.safeParse(rawManifest);
    if (parsed.success) vaultManifest = parsed.data;
  }

  let hasDemoData = false;
  let demoSnapshotDate = '';
  let demoPlatformName = '恺皓资本资产平台';
  if (rawDemo) {
    const parsed = InvestorSliceV2Schema.safeParse(rawDemo);
    if (parsed.success) {
      hasDemoData = true;
      demoSnapshotDate = parsed.data.snapshotDate;
      demoPlatformName = parsed.data.platformName;
    }
  }

  // 仅在尚未启用分人加密清单时轻探测旧版明文 latest.json，避免纯 Vault 模式下每次首屏产生多余 404
  const hasVaultManifest = Boolean(vaultManifest && vaultManifest.slots.length > 0);
  let hasLegacyPlaintext = false;
  if (!hasVaultManifest) {
    try {
      const headRes = await fetch(cacheBust('./data/latest.json'), { method: 'HEAD', cache: 'no-store' });
      hasLegacyPlaintext = headRes.ok;
    } catch {
      hasLegacyPlaintext = false;
    }
  }

  const latestBootDate =
    [vaultManifest?.snapshotDate, demoSnapshotDate].filter(Boolean).sort().at(-1) || '2026-12-29';

  return {
    hasVaultManifest,
    vaultManifest,
    hasLegacyPlaintext,
    hasDemoData,
    snapshotDate: latestBootDate,
    platformName: vaultManifest?.platformName || demoPlatformName,
  };
}

export async function loadDemoSlice(): Promise<InvestorSliceV2 | null> {
  const raw = await fetchJsonSafe('./data/demo.json');
  if (raw) {
    const parsed = InvestorSliceV2Schema.safeParse(raw);
    if (parsed.success) return parsed.data;
  }
  // 兜底：若尚无 demo.json 则尝试从 latest.json 提取演示账户
  const legacyRaw = await fetchJsonSafe('./data/latest.json');
  if (legacyRaw && typeof legacyRaw === 'object') {
    const v2 = upgradeLegacyToV2(legacyRaw as Record<string, unknown>);
    const demoInv = v2.investors.find((i) => i.demo);
    if (demoInv) return buildInvestorSlice(v2, demoInv);
  }
  return null;
}

/* ── 本地登录重试限制 ── */

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000;

export function checkLoginLockout(role: string, identifier: string): { locked: boolean; minutesLeft: number } {
  try {
    const map = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) || '{}') as Record<
      string,
      { count: number; last: number }
    >;
    const key = `${role}:${identifier.trim().toLowerCase()}`;
    const entry = map[key];
    if (entry && entry.count >= MAX_ATTEMPTS && Date.now() - entry.last < LOCKOUT_MS) {
      return {
        locked: true,
        minutesLeft: Math.max(1, Math.ceil((LOCKOUT_MS - (Date.now() - entry.last)) / 60_000)),
      };
    }
  } catch {
    // ignore
  }
  return { locked: false, minutesLeft: 0 };
}

export function recordLoginFail(role: string, identifier: string): number {
  try {
    const map = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) || '{}') as Record<
      string,
      { count: number; last: number }
    >;
    const key = `${role}:${identifier.trim().toLowerCase()}`;
    const prev = map[key] || { count: 0, last: 0 };
    const count = Date.now() - prev.last > LOCKOUT_MS ? 1 : prev.count + 1;
    map[key] = { count, last: Date.now() };
    localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(map));
    return Math.max(0, MAX_ATTEMPTS - count);
  } catch {
    return MAX_ATTEMPTS - 1;
  }
}

export function clearLoginFail(role: string, identifier: string): void {
  try {
    const map = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) || '{}') as Record<string, unknown>;
    delete map[`${role}:${identifier.trim().toLowerCase()}`];
    localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

/* ── 统一登录认证：优先 Vault 加密库，过渡期平滑兼容旧版 latest.json ── */

export interface TabSessionAuth {
  mode: SecurityMode;
  role: 'admin' | 'investor';
  identifier?: string;
  passwordHash?: string;
  vaultFile?: string;
  dekB64?: string;
  previewInvestorId?: string | null;
}

export interface PersistedTabSession {
  session: ActiveSession;
  auth: TabSessionAuth;
}

export type LoginOutcome =
  | {
      ok: true;
      session: ActiveSession;
      auth: TabSessionAuth;
      adminData?: PlatformDataV2;
      investorSlice?: InvestorSliceV2;
    }
  | {
      ok: false;
      reason: 'locked' | 'invalid' | 'no-data';
      remaining?: number;
      minutesLeft?: number;
    };

export async function authenticateUser(params: {
  role: 'investor' | 'admin';
  identifier: string;
  password: string;
  bootStatus: SiteBootStatus;
}): Promise<LoginOutcome> {
  const { role, identifier, password, bootStatus } = params;
  const trimmedId = identifier.trim();
  const trimmedPw = password.trim();

  // 演示账户直通（无需密钥、瞬时进入）
  if (
    role === 'investor' &&
    (trimmedId === '演示' || trimmedId.toLowerCase() === 'demo' || trimmedId === '006') &&
    trimmedPw === '123456'
  ) {
    const slice = await loadDemoSlice();
    if (slice) {
      return {
        ok: true,
        session: {
          role: 'investor',
          userId: slice.investor.id,
          displayName: slice.investor.name,
          securityMode: 'demo',
          isDemo: true,
        },
        auth: {
          mode: 'demo',
          role: 'investor',
        },
        investorSlice: slice,
      };
    }
  }

  const lock = checkLoginLockout(role, trimmedId);
  if (lock.locked) {
    return { ok: false, reason: 'locked', minutesLeft: lock.minutesLeft };
  }

  // 1) 优先尝试分人加密库 (data/vault/manifest.json)；若首屏尚未探测完成则即时拉取一次，避免首屏竞态
  let activeManifest = bootStatus.vaultManifest;
  if (!activeManifest) {
    const rawManifest = await fetchJsonSafe('./data/vault/manifest.json');
    if (rawManifest) {
      const parsed = VaultManifestV2Schema.safeParse(rawManifest);
      if (parsed.success && parsed.data.slots.length > 0) {
        activeManifest = parsed.data;
      }
    }
  }
  const hasActiveVault = Boolean(activeManifest && activeManifest.slots.length > 0);

  if (activeManifest && activeManifest.slots.length > 0) {
    try {
      const unlocked = await unlockVaultFromManifest({
        manifest: activeManifest,
        role,
        identifier: trimmedId,
        password: trimmedPw,
        fetchVaultFile: async (fileName) => {
          const data = await fetchJsonSafe(`./data/vault/${fileName}`);
          if (!data) throw new Error('Vault file unavailable');
          return data;
        },
      });
      if (unlocked) {
        clearLoginFail(role, trimmedId);
        if (unlocked.role === 'admin') {
          const admin =
            unlocked.data.adminUsers.find(
              (a) =>
                a.username.toLowerCase() === trimmedId.toLowerCase() ||
                a.id.toLowerCase() === trimmedId.toLowerCase() ||
                (Array.isArray(a.usernames) &&
                  a.usernames.some((u) => u.toLowerCase() === trimmedId.toLowerCase()))
            ) || unlocked.data.adminUsers[0];
          return {
            ok: true,
            session: {
              role: 'admin',
              userId: admin?.id || 'ADM-1',
              displayName: admin?.name || '管理员',
              securityMode: 'vault',
            },
            auth: {
              mode: 'vault',
              role: 'admin',
              vaultFile: unlocked.file,
              dekB64: unlocked.dekB64,
            },
            adminData: mergeAdminDraftIfNewer(unlocked.data, activeManifest.updatedAt),
          };
        }
        return {
          ok: true,
          session: {
            role: 'investor',
            userId: unlocked.slice.investor.id,
            displayName: unlocked.slice.investor.name,
            securityMode: 'vault',
          },
          auth: {
            mode: 'vault',
            role: 'investor',
            vaultFile: unlocked.file,
            dekB64: unlocked.dekB64,
          },
          investorSlice: unlocked.slice,
        };
      }
    } catch {
      // Slot matched in Vault but password decryption failed -> reject immediately
      const remaining = recordLoginFail(role, trimmedId);
      return { ok: false, reason: 'invalid', remaining };
    }
  }

  // 2) 过渡兼容：直接拉取远端最新 data/latest.json 校验凭据（仅在未启用分人加密库或明确检测到旧明文时执行）
  let remoteData: PlatformDataV2 | null = null;
  if (!hasActiveVault || bootStatus.hasLegacyPlaintext) {
    const raw = await fetchJsonSafe('./data/latest.json');
    if (raw && typeof raw === 'object') {
      remoteData = upgradeLegacyToV2(raw as Record<string, unknown>);
    }
  }
  const draft = role === 'admin' ? loadAdminDraft() : null;
  const legacyData = remoteData || draft;

  if (!legacyData) {
    const remaining = recordLoginFail(role, trimmedId);
    return { ok: false, reason: hasActiveVault ? 'invalid' : 'no-data', remaining };
  }

  const inputHash = await sha256Hex(trimmedPw);
  const lowerId = trimmedId.toLowerCase();

  if (role === 'admin') {
    const matchAdmin = (source: PlatformDataV2 | null) =>
      source?.adminUsers.find(
        (a) =>
          a.username.toLowerCase() === lowerId ||
          a.id.toLowerCase() === lowerId ||
          (Array.isArray(a.usernames) && a.usernames.some((u) => u.toLowerCase() === lowerId))
      ) || null;

    const remoteAdmin = matchAdmin(remoteData);
    const remoteMatched =
      Boolean(remoteAdmin && remoteAdmin.legacyPasswordHash && remoteAdmin.legacyPasswordHash === inputHash);
    const draftAdmin = matchAdmin(draft);
    const draftMatched =
      Boolean(draftAdmin && draftAdmin.legacyPasswordHash && draftAdmin.legacyPasswordHash === inputHash);

    if (remoteMatched && remoteAdmin) {
      clearLoginFail(role, trimmedId);
      // 若本地旧草稿与最新远端凭据不一致，自动清理旧草稿并加载最新远端数据
      if (draft && !draftMatched) {
        clearAdminDraft();
      }
      return {
        ok: true,
        session: {
          role: 'admin',
          userId: remoteAdmin.id,
          displayName: remoteAdmin.name,
          securityMode: 'transition',
        },
        auth: {
          mode: 'transition',
          role: 'admin',
          identifier: trimmedId,
          passwordHash: inputHash,
        },
        adminData: draft && draftMatched ? draft : remoteData!,
      };
    }

    if (draftMatched && draftAdmin && draft) {
      clearLoginFail(role, trimmedId);
      return {
        ok: true,
        session: {
          role: 'admin',
          userId: draftAdmin.id,
          displayName: draftAdmin.name,
          securityMode: 'transition',
        },
        auth: {
          mode: 'transition',
          role: 'admin',
          identifier: trimmedId,
          passwordHash: inputHash,
        },
        adminData: draft,
      };
    }

    const remaining = recordLoginFail(role, trimmedId);
    return { ok: false, reason: 'invalid', remaining };
  }

  // investor in transition mode
  const inv = legacyData.investors.find(
    (i) =>
      i.name.toLowerCase() === lowerId ||
      i.id.toLowerCase() === lowerId ||
      (Array.isArray(i.usernames) && i.usernames.some((u) => u.toLowerCase() === lowerId))
  );
  if (inv && inv.legacyPasswordHash && inv.legacyPasswordHash === inputHash) {
    clearLoginFail(role, trimmedId);
    return {
      ok: true,
      session: {
        role: 'investor',
        userId: inv.id,
        displayName: inv.name,
        securityMode: inv.demo ? 'demo' : 'transition',
        isDemo: inv.demo,
      },
      auth: {
        mode: inv.demo ? 'demo' : 'transition',
        role: 'investor',
        identifier: trimmedId,
        passwordHash: inputHash,
      },
      investorSlice: buildInvestorSlice(legacyData, inv),
    };
  }

  const remaining = recordLoginFail(role, trimmedId);
  return { ok: false, reason: 'invalid', remaining };
}

/* ── 标签页级会话保持（刷新不退出且每次强制拉取最新远端数据，关闭标签页自动销毁） ── */

export function saveTabSession(persisted: PersistedTabSession): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(persisted));
  } catch {
    // ignore quota / privacy-mode errors
  }
}

export function loadTabSessionMeta(): PersistedTabSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedTabSession;
    if (!parsed?.session || !parsed?.auth) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearTabSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

export async function restoreTabSession(bootStatus: SiteBootStatus): Promise<{
  session: ActiveSession;
  auth: TabSessionAuth;
  adminData?: PlatformDataV2;
  investorSlice?: InvestorSliceV2;
} | null> {
  const saved = loadTabSessionMeta();
  if (!saved) return null;

  const { session, auth } = saved;

  try {
    // 1) 演示账户：每次刷新实时拉取最新 data/demo.json
    if (auth.mode === 'demo') {
      const slice = await loadDemoSlice();
      if (!slice) {
        clearTabSession();
        return null;
      }
      return { session, auth, investorSlice: slice };
    }

    // 2) 分人加密 Vault 模式：用标签页内 DEK 实时拉取并解密最新远端密文文件
    if (auth.mode === 'vault' && auth.vaultFile && auth.dekB64) {
      const unlocked = await unlockVaultFileWithDek({
        role: auth.role,
        file: auth.vaultFile,
        dekB64: auth.dekB64,
        fetchVaultFile: async (fileName) => {
          const data = await fetchJsonSafe(`./data/vault/${fileName}`);
          if (!data) throw new Error('Vault file unavailable');
          return data;
        },
      });
      if (unlocked.role === 'admin') {
        const latestAdmin = mergeAdminDraftIfNewer(
          unlocked.data,
          bootStatus.vaultManifest?.updatedAt
        );
        if (auth.previewInvestorId) {
          const targetInv = latestAdmin.investors.find((i) => i.id === auth.previewInvestorId);
          if (targetInv) {
            return {
              session,
              auth,
              adminData: latestAdmin,
              investorSlice: buildInvestorSlice(latestAdmin, targetInv),
            };
          }
        }
        return {
          session: session.isAdminPreview && session.adminSnapshot
            ? {
                role: 'admin',
                userId: session.adminSnapshot.userId,
                displayName: session.adminSnapshot.displayName,
                securityMode: session.adminSnapshot.securityMode,
              }
            : session,
          auth: { ...auth, previewInvestorId: null },
          adminData: latestAdmin,
        };
      }
      return { session, auth, investorSlice: unlocked.slice };
    }

    // 3) 过渡兼容模式：每次刷新强制无缓存拉取最新 data/latest.json 并复核口令哈希
    if (auth.mode === 'transition' && auth.identifier && auth.passwordHash) {
      let remoteData: PlatformDataV2 | null = null;
      if (!bootStatus.hasVaultManifest || bootStatus.hasLegacyPlaintext) {
        const raw = await fetchJsonSafe('./data/latest.json');
        if (raw && typeof raw === 'object') {
          remoteData = upgradeLegacyToV2(raw as Record<string, unknown>);
        }
      }
      const lowerId = auth.identifier.trim().toLowerCase();

      if (auth.role === 'admin') {
        const draft = loadAdminDraft();
        const matchAdmin = (source: PlatformDataV2 | null) =>
          source?.adminUsers.find(
            (a) =>
              a.username.toLowerCase() === lowerId ||
              a.id.toLowerCase() === lowerId ||
              (Array.isArray(a.usernames) && a.usernames.some((u) => u.toLowerCase() === lowerId))
          ) || null;
        const remoteAdmin = matchAdmin(remoteData);
        const remoteMatched = Boolean(
          remoteAdmin && remoteAdmin.legacyPasswordHash === auth.passwordHash
        );
        const draftAdmin = matchAdmin(draft);
        const draftMatched = Boolean(
          draftAdmin && draftAdmin.legacyPasswordHash === auth.passwordHash
        );

        let resolvedAdminData: PlatformDataV2 | null = null;
        if (remoteMatched) {
          if (draft && !draftMatched) clearAdminDraft();
          resolvedAdminData = draft && draftMatched ? draft : remoteData!;
        } else if (draftMatched && draft) {
          resolvedAdminData = draft;
        }

        if (!resolvedAdminData) {
          clearTabSession();
          return null;
        }

        if (auth.previewInvestorId) {
          const targetInv = resolvedAdminData.investors.find(
            (i) => i.id === auth.previewInvestorId
          );
          if (targetInv) {
            return {
              session,
              auth,
              adminData: resolvedAdminData,
              investorSlice: buildInvestorSlice(resolvedAdminData, targetInv),
            };
          }
        }
        return {
          session: session.isAdminPreview && session.adminSnapshot
            ? {
                role: 'admin',
                userId: session.adminSnapshot.userId,
                displayName: session.adminSnapshot.displayName,
                securityMode: session.adminSnapshot.securityMode,
              }
            : session,
          auth: { ...auth, previewInvestorId: null },
          adminData: resolvedAdminData,
        };
      }

      // 投资者过渡模式：强制使用最新远端 data/latest.json
      if (!remoteData) {
        clearTabSession();
        return null;
      }
      const inv = remoteData.investors.find(
        (i) =>
          i.name.toLowerCase() === lowerId ||
          i.id.toLowerCase() === lowerId ||
          (Array.isArray(i.usernames) && i.usernames.some((u) => u.toLowerCase() === lowerId))
      );
      if (!inv || !inv.legacyPasswordHash || inv.legacyPasswordHash !== auth.passwordHash) {
        clearTabSession();
        return null;
      }
      return {
        session: {
          role: 'investor',
          userId: inv.id,
          displayName: inv.name,
          securityMode: inv.demo ? 'demo' : 'transition',
          isDemo: inv.demo,
        },
        auth,
        investorSlice: buildInvestorSlice(remoteData, inv),
      };
    }
  } catch {
    // 解密或拉取失败则清理旧会话，回到登录页
  }

  clearTabSession();
  return null;
}

/* ── 管理员本地草稿持久化（防止刷新丢失未发布的编辑，且远端密文库更新时自动失效旧草稿） ── */

interface StoredAdminDraft {
  savedAt: number;
  baseRemoteUpdatedAt?: string | null;
  data: PlatformDataV2;
}

export function saveAdminDraft(
  data: PlatformDataV2,
  baseRemoteUpdatedAt?: string | null
): void {
  try {
    localStorage.setItem(
      ADMIN_DRAFT_KEY,
      JSON.stringify({
        savedAt: Date.now(),
        baseRemoteUpdatedAt: baseRemoteUpdatedAt || null,
        data,
      })
    );
  } catch (err) {
    console.error('Failed to save admin draft:', err);
  }
}

function loadAdminDraftEntry(): StoredAdminDraft | null {
  try {
    const raw = localStorage.getItem(ADMIN_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      savedAt?: unknown;
      baseRemoteUpdatedAt?: unknown;
      data?: unknown;
    };
    const validated = PlatformDataV2Schema.safeParse(parsed.data);
    if (!validated.success) return null;
    return {
      savedAt: typeof parsed.savedAt === 'number' && Number.isFinite(parsed.savedAt) ? parsed.savedAt : 0,
      baseRemoteUpdatedAt:
        typeof parsed.baseRemoteUpdatedAt === 'string' && parsed.baseRemoteUpdatedAt.trim()
          ? parsed.baseRemoteUpdatedAt.trim()
          : null,
      data: validated.data,
    };
  } catch {
    return null;
  }
}

export function loadAdminDraft(): PlatformDataV2 | null {
  return loadAdminDraftEntry()?.data ?? null;
}

export function clearAdminDraft(): void {
  try {
    localStorage.removeItem(ADMIN_DRAFT_KEY);
  } catch {
    // ignore
  }
}

export function hasAdminDraft(): boolean {
  return loadAdminDraft() !== null;
}

export function mergeAdminDraftIfNewer(
  remoteData: PlatformDataV2,
  remoteUpdatedAt?: string | null
): PlatformDataV2 {
  const entry = loadAdminDraftEntry();
  if (!entry) return remoteData;

  // 若远端加密库已有更新发布（时间戳晚于本地草稿，或本地草稿基于旧版远端基线生成），自动丢弃过期草稿以免覆盖最新数据
  const remoteTs = remoteUpdatedAt ? Date.parse(remoteUpdatedAt) : NaN;
  const hasRemoteStamp = Boolean(remoteUpdatedAt && Number.isFinite(remoteTs));
  const draftMatchesRemoteBase =
    !hasRemoteStamp ||
    (entry.baseRemoteUpdatedAt != null && entry.baseRemoteUpdatedAt === remoteUpdatedAt);
  const draftOlderThanRemote = hasRemoteStamp && entry.savedAt <= remoteTs;

  if (!draftMatchesRemoteBase || draftOlderThanRemote) {
    clearAdminDraft();
    return remoteData;
  }

  const draft = entry.data;
  const remoteAdminVaults = new Map(
    remoteData.adminUsers.filter((a) => a.vault).map((a) => [a.id, a.vault])
  );
  const remoteInvVaults = new Map(
    remoteData.investors.filter((i) => i.vault).map((i) => [i.id, i.vault])
  );
  const hasMissingVault =
    draft.adminUsers.some((a) => !a.vault && remoteAdminVaults.has(a.id)) ||
    draft.investors.some((i) => !i.vault && remoteInvVaults.has(i.id));
  if (!hasMissingVault) return draft;
  return {
    ...draft,
    settings: {
      ...draft.settings,
      manifestSalt: draft.settings.manifestSalt || remoteData.settings.manifestSalt,
    },
    adminUsers: draft.adminUsers.map((a) =>
      !a.vault && remoteAdminVaults.has(a.id) ? { ...a, vault: remoteAdminVaults.get(a.id)! } : a
    ),
    investors: draft.investors.map((i) =>
      !i.vault && remoteInvVaults.has(i.id) ? { ...i, vault: remoteInvVaults.get(i.id)! } : i
    ),
  };
}

/* ── 文件下载与导入辅助 ── */

export function triggerDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportV2JsonBackup(data: PlatformDataV2): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  triggerDownloadBlob(blob, `kaihao-platform-v2-${data.snapshotDate || 'backup'}.json`);
}

export function parseImportedPlatformJson(text: string): PlatformDataV2 {
  const raw = JSON.parse(text) as Record<string, unknown>;
  return upgradeLegacyToV2(raw);
}

export async function parseImportedInvestorsExcel(
  arrayBuffer: ArrayBuffer
): Promise<Array<{ name: string; password: string }>> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(arrayBuffer, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws);
  if (!rows.length) throw new Error('工作表中没有数据行');

  return rows.map((row, idx) => {
    const name = String(row['姓名'] ?? row.name ?? '').trim();
    if (!name) throw new Error(`第 ${idx + 2} 行缺少姓名`);
    const password = String(row['密码'] ?? row.password ?? '').trim();
    if (password.length < 6) throw new Error(`第 ${idx + 2} 行密码长度不足 6 位`);
    return { name, password };
  });
}

export function generateNextInvestorId(existingIds: string[]): string {
  const set = new Set(existingIds);
  let n = 1;
  while (true) {
    const id = String(n).padStart(3, '0');
    if (!id.includes('4') && !set.has(id)) return id;
    n++;
  }
}

export function generateUniqueId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}
