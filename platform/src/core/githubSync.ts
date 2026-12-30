import { buildVaultReleaseBundle } from './vault';
import { EncryptedVaultFileV2Schema, type PlatformDataV2 } from './schema';
import type { Lang } from '../i18n/dict';
import { tr } from '../i18n/localize';

export const GITHUB_SYNC_CONFIG_KEY = 'kh-v2-github-sync-config';

export interface GitHubSyncConfig {
  owner: string;
  repo: string;
  branch: string;
  token: string;
}

export const DEFAULT_GITHUB_SYNC_CONFIG: GitHubSyncConfig = {
  owner: '777cola',
  repo: 'investment-asset-platform',
  branch: 'main',
  token: '',
};

export type SyncStepId = 'encrypt' | 'fetch_ref' | 'commit_push' | 'track_ci';
export type SyncStepStatus = 'pending' | 'running' | 'success' | 'warning' | 'error';

export interface SyncStepState {
  id: SyncStepId;
  label: string;
  status: SyncStepStatus;
  detail?: string;
}

export interface WorkflowRunStatus {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  url: string;
}

export interface GitHubSyncProgress {
  overall: 'idle' | 'running' | 'success' | 'error';
  percent: number;
  headline: string;
  steps: SyncStepState[];
  commitSha?: string;
  commitUrl?: string;
  workflows: WorkflowRunStatus[];
  errorMessage?: string;
  updatedAt?: string;
}

export function loadGitHubSyncConfig(): GitHubSyncConfig {
  try {
    const raw = localStorage.getItem(GITHUB_SYNC_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_GITHUB_SYNC_CONFIG };
    const parsed = JSON.parse(raw) as Partial<GitHubSyncConfig>;
    return {
      owner: (parsed.owner || DEFAULT_GITHUB_SYNC_CONFIG.owner).trim(),
      repo: (parsed.repo || DEFAULT_GITHUB_SYNC_CONFIG.repo).trim(),
      branch: (parsed.branch || DEFAULT_GITHUB_SYNC_CONFIG.branch).trim(),
      token: typeof parsed.token === 'string' ? parsed.token.trim() : '',
    };
  } catch {
    return { ...DEFAULT_GITHUB_SYNC_CONFIG };
  }
}

export function saveGitHubSyncConfig(cfg: GitHubSyncConfig): void {
  try {
    localStorage.setItem(
      GITHUB_SYNC_CONFIG_KEY,
      JSON.stringify({
        owner: cfg.owner.trim() || DEFAULT_GITHUB_SYNC_CONFIG.owner,
        repo: cfg.repo.trim() || DEFAULT_GITHUB_SYNC_CONFIG.repo,
        branch: cfg.branch.trim() || DEFAULT_GITHUB_SYNC_CONFIG.branch,
        token: cfg.token.trim(),
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function clearGitHubSyncToken(): void {
  const cur = loadGitHubSyncConfig();
  saveGitHubSyncConfig({ ...cur, token: '' });
}

class GitHubApiError extends Error {
  status: number;
  acceptedPermissions?: string;
  oauthScopes?: string;
  constructor(
    status: number,
    message: string,
    meta?: { acceptedPermissions?: string; oauthScopes?: string }
  ) {
    super(message);
    this.status = status;
    this.acceptedPermissions = meta?.acceptedPermissions;
    this.oauthScopes = meta?.oauthScopes;
  }
}

function formatGitHubError(
  status: number,
  bodyMsg: string,
  lang: Lang,
  meta?: { acceptedPermissions?: string; oauthScopes?: string }
): string {
  if (status === 401) {
    return tr(
      lang,
      'GitHub Token 无效或已过期，请检查或重新生成 Token。',
      'GitHub Token 無效或已過期，請檢查或重新產生 Token。',
      'Invalid or expired GitHub Token. Please verify or regenerate your PAT.'
    );
  }
  if (status === 403) {
    const scopeNote =
      meta?.oauthScopes !== undefined && meta.oauthScopes !== ''
        ? tr(
            lang,
            `（当前 Token 权限：${meta.oauthScopes}）`,
            `（目前 Token 權限：${meta.oauthScopes}）`,
            ` (Current scopes: ${meta.oauthScopes})`
          )
        : '';
    const detail = bodyMsg ? ` [${bodyMsg}]` : '';
    return tr(
      lang,
      `Token 缺少仓库写入权限${scopeNote}${detail}。若用 Fine-Grained PAT，请将 Repository access 选为 Only select repositories（勾选本仓库），并在 Repository permissions 中把 Contents 设为 Read and write；若用 Classic Token，请勾选 repo 或 public_repo。`,
      `Token 缺少倉庫寫入權限${scopeNote}${detail}。若用 Fine-Grained PAT，請將 Repository access 選為 Only select repositories（勾選本倉庫），並在 Repository permissions 中把 Contents 設為 Read and write；若用 Classic Token，請勾選 repo 或 public_repo。`,
      `Token lacks repository write permission${scopeNote}${detail}. For Fine-Grained PATs, select "Only select repositories" and set Repository permissions -> Contents to "Read and write". For Classic PATs, enable "repo" or "public_repo".`
    );
  }
  if (status === 404) {
    return tr(
      lang,
      '未找到目标仓库或分支，请核对仓库名称与 Token 授权范围。',
      '找不到目標倉庫或分支，請核對倉庫名稱與 Token 授權範圍。',
      'Repository or branch not found. Verify owner/repo/branch and token scope.'
    );
  }
  if (status === 422) {
    return tr(
      lang,
      `远端分支已更新导致提交冲突 (${bodyMsg || '422'})，请点击重试。`,
      `遠端分支已更新導致提交衝突 (${bodyMsg || '422'})，請點擊重試。`,
      `Branch update conflict (${bodyMsg || '422'}). Please retry.`
    );
  }
  return tr(
    lang,
    `GitHub API 请求失败 (HTTP ${status}${bodyMsg ? `：${bodyMsg}` : ''})`,
    `GitHub API 請求失敗 (HTTP ${status}${bodyMsg ? `：${bodyMsg}` : ''})`,
    `GitHub API request failed (HTTP ${status}${bodyMsg ? `: ${bodyMsg}` : ''})`
  );
}

async function ghRequestWithMeta<T>(
  fetchImpl: typeof fetch,
  url: string,
  token: string,
  init: RequestInit = {}
): Promise<{ data: T; oauthScopes: string | null; acceptedPermissions: string | null }> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (init.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetchImpl(url, {
    ...init,
    headers,
    cache: 'no-store',
  });
  const oauthScopes = res.headers?.get?.('x-oauth-scopes') ?? null;
  const acceptedPermissions = res.headers?.get?.('x-accepted-github-permissions') ?? null;
  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  if (!res.ok) {
    const apiMsg =
      json && typeof json === 'object' && 'message' in json
        ? String((json as { message?: unknown }).message || '')
        : text.slice(0, 140);
    throw new GitHubApiError(res.status, apiMsg, {
      oauthScopes: oauthScopes ?? undefined,
      acceptedPermissions: acceptedPermissions ?? undefined,
    });
  }
  return { data: json as T, oauthScopes, acceptedPermissions };
}

async function ghRequest<T>(
  fetchImpl: typeof fetch,
  url: string,
  token: string,
  init: RequestInit = {}
): Promise<T> {
  const { data } = await ghRequestWithMeta<T>(fetchImpl, url, token, init);
  return data;
}

export async function testGitHubConnection(
  config: GitHubSyncConfig,
  lang: Lang,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; message: string; canPush?: boolean }> {
  const owner = config.owner.trim();
  const repo = config.repo.trim();
  const token = config.token.trim();
  if (!token) {
    return {
      ok: false,
      message: tr(lang, '请先填写 GitHub Token', '請先填寫 GitHub Token', 'Enter a GitHub Token first'),
    };
  }
  try {
    const { data: info, oauthScopes } = await ghRequestWithMeta<{
      full_name?: string;
      default_branch?: string;
      private?: boolean;
      permissions?: { push?: boolean };
    }>(
      fetchImpl,
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
      token
    );

    const repoLabel = info.full_name || `${owner}/${repo}`;
    if (info.permissions?.push === false) {
      return {
        ok: false,
        canPush: false,
        message: tr(
          lang,
          `已连接到 ${repoLabel}，但当前账号对该仓库只有只读权限。`,
          `已連線到 ${repoLabel}，但目前帳號對該倉庫僅有唯讀權限。`,
          `Connected to ${repoLabel}, but this account only has read-only access.`
        ),
      };
    }

    // Classic PAT (ghp_...) 通过 X-OAuth-Scopes 可直接精确检测是否勾选 repo / public_repo
    if (oauthScopes !== null) {
      const scopes = oauthScopes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const hasWriteScope = scopes.includes('repo') || (!info.private && scopes.includes('public_repo'));
      if (!hasWriteScope) {
        return {
          ok: false,
          canPush: false,
          message: tr(
            lang,
            `已连接到 ${repoLabel}，但当前 Classic Token 缺少写入权限（已有权限：${scopes.join(', ') || '无'}，需要勾选 repo 或 public_repo）。`,
            `已連線到 ${repoLabel}，但目前 Classic Token 缺少寫入權限（已有權限：${scopes.join(', ') || '無'}，需要勾選 repo 或 public_repo）。`,
            `Connected to ${repoLabel}, but this Classic Token lacks write scope (has: ${scopes.join(', ') || 'none'}; requires repo or public_repo).`
          ),
        };
      }
      return {
        ok: true,
        canPush: true,
        message: tr(
          lang,
          `连接成功：${repoLabel}（已验证写入权限：${scopes.join(', ')}）`,
          `連線成功：${repoLabel}（已驗證寫入權限：${scopes.join(', ')}）`,
          `Connected to ${repoLabel} (write scope verified: ${scopes.join(', ')})`
        ),
      };
    }

    // Fine-Grained PAT (github_pat_...) 在公开仓库上 GET /repos 不会暴露 Contents 写权限，如实提示用户核对勾选
    if (token.startsWith('github_pat_')) {
      return {
        ok: true,
        canPush: undefined,
        message: tr(
          lang,
          `已连接到 ${repoLabel}。注意：Fine-Grained Token 需在 GitHub 选择「Only select repositories → ${repo}」并将 Repository permissions → Contents 设为 Read and write，否则推送时会报 403。`,
          `已連線到 ${repoLabel}。注意：Fine-Grained Token 需在 GitHub 選擇「Only select repositories → ${repo}」並將 Repository permissions → Contents 設為 Read and write，否則推送時會報 403。`,
          `Connected to ${repoLabel}. Note: Fine-Grained PATs must select "Only select repositories -> ${repo}" and set Contents to "Read and write" or push will return HTTP 403.`
        ),
      };
    }

    return {
      ok: true,
      canPush: true,
      message: tr(
        lang,
        `连接成功：${repoLabel}（具备仓库访问权限）`,
        `連線成功：${repoLabel}（具備倉庫存取權限）`,
        `Connected to ${repoLabel} (repository access verified)`
      ),
    };
  } catch (err) {
    if (err instanceof GitHubApiError) {
      return {
        ok: false,
        message: formatGitHubError(err.status, err.message, lang, {
          oauthScopes: err.oauthScopes,
          acceptedPermissions: err.acceptedPermissions,
        }),
      };
    }
    return {
      ok: false,
      message: tr(
        lang,
        `网络请求失败：${err instanceof Error ? err.message : String(err)}`,
        `網路請求失敗：${err instanceof Error ? err.message : String(err)}`,
        `Network request failed: ${err instanceof Error ? err.message : String(err)}`
      ),
    };
  }
}

export interface SyncReportConfigParams {
  data: PlatformDataV2;
  config: GitHubSyncConfig;
  lang: Lang;
  onProgress: (state: GitHubSyncProgress) => void;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  pollIntervalMs?: number;
  maxPollAttempts?: number;
}

export async function syncReportSubscriptionsToGitHub(
  params: SyncReportConfigParams
): Promise<GitHubSyncProgress> {
  const {
    data,
    config,
    lang,
    onProgress,
    signal,
    fetchImpl = fetch,
    pollIntervalMs = 3000,
    maxPollAttempts = 36,
  } = params;

  const owner = config.owner.trim() || DEFAULT_GITHUB_SYNC_CONFIG.owner;
  const repo = config.repo.trim() || DEFAULT_GITHUB_SYNC_CONFIG.repo;
  const branch = config.branch.trim() || DEFAULT_GITHUB_SYNC_CONFIG.branch;
  const token = config.token.trim();

  const steps: SyncStepState[] = [
    {
      id: 'encrypt',
      label: tr(lang, '本地 AES-256-GCM 加密配置', '本機 AES-256-GCM 加密設定', 'Encrypt config locally (AES-256-GCM)'),
      status: 'pending',
    },
    {
      id: 'fetch_ref',
      label: tr(lang, '读取 GitHub 最新分支基线', '讀取 GitHub 最新分支基線', 'Fetch latest GitHub branch HEAD'),
      status: 'pending',
    },
    {
      id: 'commit_push',
      label: tr(lang, '提交并推送密文到 GitHub', '提交並推送密文到 GitHub', 'Commit & push encrypted vault to GitHub'),
      status: 'pending',
    },
    {
      id: 'track_ci',
      label: tr(lang, '追踪线上部署与 Gitee 镜像同步', '追蹤線上部署與 Gitee 鏡像同步', 'Track Pages deploy & Gitee mirror sync'),
      status: 'pending',
    },
  ];

  let state: GitHubSyncProgress = {
    overall: 'running',
    percent: 5,
    headline: tr(lang, '准备同步每日日报推送配置…', '準備同步每日日報推送設定…', 'Preparing daily report config sync…'),
    steps: steps.map((s) => ({ ...s })),
    workflows: [],
  };

  const emit = (patch: Partial<GitHubSyncProgress>) => {
    state = {
      ...state,
      ...patch,
      steps: steps.map((s) => ({ ...s })),
    };
    onProgress(state);
  };

  const setStep = (id: SyncStepId, status: SyncStepStatus, detail?: string) => {
    const s = steps.find((item) => item.id === id);
    if (s) {
      s.status = status;
      if (detail !== undefined) s.detail = detail;
    }
  };

  const failAt = (id: SyncStepId, message: string): GitHubSyncProgress => {
    setStep(id, 'error', message);
    emit({
      overall: 'error',
      headline: tr(lang, '同步到 GitHub 失败', '同步到 GitHub 失敗', 'GitHub sync failed'),
      errorMessage: message,
    });
    return state;
  };

  if (!token) {
    return failAt(
      'encrypt',
      tr(
        lang,
        '请先配置 GitHub Token（仅保存在当前浏览器本地，不会写入仓库）。',
        '請先設定 GitHub Token（僅保存在目前瀏覽器本機，不會寫入倉庫）。',
        'Configure your GitHub Token first (stored locally in this browser only).'
      )
    );
  }

  const nowIso = new Date().toISOString();
  const subs = data.settings.reportSubscriptions ?? {
    dailyInvestorIds: ['007', '001', '002'],
    includeFridayWeekly: true,
    sendTime: '19:00',
    language: 'zh' as const,
  };
  const realCount = data.investors
    .filter((i) => !i.demo && subs.dailyInvestorIds.includes(i.id))
    .length;

  const dataWithTimestamp: PlatformDataV2 = {
    ...data,
    settings: {
      ...data.settings,
      reportSubscriptions: {
        ...subs,
        updatedAt: nowIso,
      },
    },
  };

  // Step 1: 客户端 AES-256-GCM 加密，仅打包管理员密文分片与 manifest.json（零明文）
  setStep('encrypt', 'running', tr(lang, '正在封装管理员加密分片…', '正在封裝管理員加密分片…', 'Encrypting admin vault slice…'));
  emit({
    percent: 15,
    headline: tr(lang, '正在本地加密推送配置…', '正在本機加密推送設定…', 'Encrypting push settings locally…'),
  });

  let filesToCommit: Array<{ path: string; content: string }> = [];
  try {
    const bundle = await buildVaultReleaseBundle(dataWithTimestamp);
    const adminEntries = Object.entries(bundle.files).filter(([name]) => name.startsWith('admin_'));
    if (adminEntries.length === 0) {
      return failAt(
        'encrypt',
        tr(
          lang,
          '当前管理员账号尚未初始化加密信封，请先在「数据与加密发布」设置口令后再直推 GitHub。',
          '目前管理員帳號尚未初始化加密信封，請先在「資料與加密發布」設定口令後再直推 GitHub。',
          'Admin account has no vault envelope yet. Enroll password in Data & Vault before pushing.'
        )
      );
    }

    for (const [fileName, payload] of adminEntries) {
      EncryptedVaultFileV2Schema.parse(payload);
      filesToCommit.push({
        path: `data/vault/${fileName}`,
        content: JSON.stringify(payload),
      });
    }
    filesToCommit.push({
      path: 'data/vault/manifest.json',
      content: JSON.stringify(bundle.manifest, null, 2),
    });

    setStep(
      'encrypt',
      'success',
      tr(
        lang,
        `已生成 ${filesToCommit.length} 个加密文件（零明文，已选 ${realCount} 位投资人）`,
        `已產生 ${filesToCommit.length} 個加密檔案（零明文，已選 ${realCount} 位投資人）`,
        `Encrypted ${filesToCommit.length} vault files (0 plaintext, ${realCount} investors)`
      )
    );
    emit({ percent: 30, updatedAt: nowIso });
  } catch (err) {
    return failAt(
      'encrypt',
      tr(
        lang,
        `本地加密失败：${err instanceof Error ? err.message : String(err)}`,
        `本機加密失敗：${err instanceof Error ? err.message : String(err)}`,
        `Local encryption failed: ${err instanceof Error ? err.message : String(err)}`
      )
    );
  }

  const repoApi = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const datePart = nowIso.slice(0, 10);
  const commitMessage = `更新每日投资日报微信推送配置 (${datePart} · ${realCount} 位投资人)`;

  // Step 2 & 3: 读取分支 HEAD 并以单次原子提交推送（遇到 422 并发冲突自动重试 1 次）
  let newCommitSha = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    setStep(
      'fetch_ref',
      'running',
      tr(
        lang,
        `正在读取 ${owner}/${repo}@${branch} 最新提交…`,
        `正在讀取 ${owner}/${repo}@${branch} 最新提交…`,
        `Reading ${owner}/${repo}@${branch} HEAD…`
      )
    );
    emit({
      percent: 45,
      headline: tr(lang, '正在连接 GitHub 仓库…', '正在連線 GitHub 倉庫…', 'Connecting to GitHub repository…'),
    });

    let headSha = '';
    let baseTreeSha = '';
    try {
      const refData = await ghRequest<{ object: { sha: string } }>(
        fetchImpl,
        `${repoApi}/git/ref/heads/${encodeURIComponent(branch)}`,
        token
      );
      headSha = refData.object.sha;
      const commitData = await ghRequest<{ tree: { sha: string } }>(
        fetchImpl,
        `${repoApi}/git/commits/${headSha}`,
        token
      );
      baseTreeSha = commitData.tree.sha;
      setStep(
        'fetch_ref',
        'success',
        tr(
          lang,
          `基线 ${branch} @ ${headSha.slice(0, 7)}`,
          `基線 ${branch} @ ${headSha.slice(0, 7)}`,
          `Base ${branch} @ ${headSha.slice(0, 7)}`
        )
      );
      emit({ percent: 60 });
    } catch (err) {
      const msg =
        err instanceof GitHubApiError
          ? formatGitHubError(err.status, err.message, lang, {
              oauthScopes: err.oauthScopes,
              acceptedPermissions: err.acceptedPermissions,
            })
          : tr(
              lang,
              `无法连接 GitHub：${err instanceof Error ? err.message : String(err)}`,
              `無法連線 GitHub：${err instanceof Error ? err.message : String(err)}`,
              `Failed to connect to GitHub: ${err instanceof Error ? err.message : String(err)}`
            );
      return failAt('fetch_ref', msg);
    }

    setStep(
      'commit_push',
      'running',
      tr(lang, '正在上传密文分片并创建提交…', '正在上傳密文分片並建立提交…', 'Uploading encrypted blobs & committing…')
    );
    emit({
      percent: 72,
      headline: tr(lang, '正在推送加密配置到 GitHub…', '正在推送加密設定到 GitHub…', 'Pushing encrypted config to GitHub…'),
    });

    try {
      const treeEntries: Array<{ path: string; mode: '100644'; type: 'blob'; sha: string }> = [];
      for (const file of filesToCommit) {
        const blob = await ghRequest<{ sha: string }>(fetchImpl, `${repoApi}/git/blobs`, token, {
          method: 'POST',
          body: JSON.stringify({ content: file.content, encoding: 'utf-8' }),
        });
        treeEntries.push({
          path: file.path,
          mode: '100644',
          type: 'blob',
          sha: blob.sha,
        });
      }

      const tree = await ghRequest<{ sha: string }>(fetchImpl, `${repoApi}/git/trees`, token, {
        method: 'POST',
        body: JSON.stringify({
          base_tree: baseTreeSha,
          tree: treeEntries,
        }),
      });

      const commit = await ghRequest<{ sha: string }>(fetchImpl, `${repoApi}/git/commits`, token, {
        method: 'POST',
        body: JSON.stringify({
          message: commitMessage,
          tree: tree.sha,
          parents: [headSha],
        }),
      });

      await ghRequest<unknown>(
        fetchImpl,
        `${repoApi}/git/refs/heads/${encodeURIComponent(branch)}`,
        token,
        {
          method: 'PATCH',
          body: JSON.stringify({ sha: commit.sha, force: false }),
        }
      );

      newCommitSha = commit.sha;
      const commitUrl = `https://github.com/${owner}/${repo}/commit/${newCommitSha}`;
      setStep(
        'commit_push',
        'success',
        tr(
          lang,
          `已推送提交 ${newCommitSha.slice(0, 7)} 至 ${branch}`,
          `已推送提交 ${newCommitSha.slice(0, 7)} 至 ${branch}`,
          `Pushed commit ${newCommitSha.slice(0, 7)} to ${branch}`
        )
      );
      emit({
        percent: 82,
        commitSha: newCommitSha,
        commitUrl,
        headline: tr(
          lang,
          `已成功上传到 GitHub（${newCommitSha.slice(0, 7)}），正在追踪自动部署…`,
          `已成功上傳到 GitHub（${newCommitSha.slice(0, 7)}），正在追蹤自動部署…`,
          `Uploaded to GitHub (${newCommitSha.slice(0, 7)}), tracking automated deploy…`
        ),
      });
      break;
    } catch (err) {
      if (err instanceof GitHubApiError && err.status === 422 && attempt === 1) {
        continue;
      }
      const msg =
        err instanceof GitHubApiError
          ? formatGitHubError(err.status, err.message, lang, {
              oauthScopes: err.oauthScopes,
              acceptedPermissions: err.acceptedPermissions,
            })
          : tr(
              lang,
              `推送提交失败：${err instanceof Error ? err.message : String(err)}`,
              `推送提交失敗：${err instanceof Error ? err.message : String(err)}`,
              `Commit push failed: ${err instanceof Error ? err.message : String(err)}`
            );
      return failAt('commit_push', msg);
    }
  }

  // Step 4: 实时轮询 GitHub Actions（Deploy GitHub Pages + Sync to Gitee）
  setStep(
    'track_ci',
    'running',
    tr(
      lang,
      '等待 GitHub Actions 触发线上部署与 Gitee 同步…',
      '等待 GitHub Actions 觸發線上部署與 Gitee 同步…',
      'Waiting for GitHub Actions deploy & Gitee sync…'
    )
  );
  emit({ percent: 86 });

  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      if (signal?.aborted) {
        resolve();
        return;
      }
      const timer = setTimeout(resolve, ms);
      signal?.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true }
      );
    });

  let latestRuns: WorkflowRunStatus[] = [];
  for (let poll = 0; poll < maxPollAttempts; poll++) {
    if (signal?.aborted) {
      setStep(
        'track_ci',
        'warning',
        tr(
          lang,
          '已停止等待，部署与 Gitee 镜像同步仍在 GitHub 后台继续执行。',
          '已停止等待，部署與 Gitee 鏡像同步仍在 GitHub 後台繼續執行。',
          'Stopped tracking; deploy & Gitee mirror continue in GitHub Actions.'
        )
      );
      emit({
        overall: 'success',
        percent: 100,
        headline: tr(
          lang,
          `推送配置已上传至 GitHub（${newCommitSha.slice(0, 7)}），后台持续部署中`,
          `推送設定已上傳至 GitHub（${newCommitSha.slice(0, 7)}），後台持續部署中`,
          `Config pushed to GitHub (${newCommitSha.slice(0, 7)}); deployment running in background`
        ),
        workflows: latestRuns,
      });
      return state;
    }

    if (poll > 0) {
      await sleep(pollIntervalMs);
    }

    try {
      const dataRuns = await ghRequest<{
        workflow_runs?: Array<{
          id: number;
          name: string;
          status: string;
          conclusion: string | null;
          html_url: string;
        }>;
      }>(
        fetchImpl,
        `${repoApi}/actions/runs?head_sha=${encodeURIComponent(newCommitSha)}&per_page=10`,
        token
      );
      const runs = (dataRuns.workflow_runs || []).map((r) => ({
        id: r.id,
        name: r.name,
        status: r.status,
        conclusion: r.conclusion,
        url: r.html_url,
      }));
      latestRuns = runs;

      if (runs.length > 0) {
        const completedCount = runs.filter((r) => r.status === 'completed').length;
        const pct = Math.min(98, 86 + Math.round((completedCount / runs.length) * 12));
        const allDone = completedCount === runs.length;
        const anyFailed = runs.some(
          (r) => r.status === 'completed' && r.conclusion && r.conclusion !== 'success' && r.conclusion !== 'skipped'
        );

        if (allDone && !anyFailed) {
          setStep(
            'track_ci',
            'success',
            tr(
              lang,
              `全部 ${runs.length} 条流水线执行成功（线上站点与 Gitee 镜像均已更新）`,
              `全部 ${runs.length} 條流水線執行成功（線上站點與 Gitee 鏡像均已更新）`,
              `All ${runs.length} workflow(s) succeeded (live site & Gitee mirror updated)`
            )
          );
          emit({
            overall: 'success',
            percent: 100,
            headline: tr(
              lang,
              `同步成功：配置已推送至 GitHub（${newCommitSha.slice(0, 7)}）并完成线上与 Gitee 更新`,
              `同步成功：設定已推送至 GitHub（${newCommitSha.slice(0, 7)}）並完成線上與 Gitee 更新`,
              `Sync succeeded: pushed (${newCommitSha.slice(0, 7)}) and deployed live & to Gitee`
            ),
            workflows: runs,
          });
          return state;
        }

        if (allDone && anyFailed) {
          const failedNames = runs
            .filter((r) => r.conclusion && r.conclusion !== 'success' && r.conclusion !== 'skipped')
            .map((r) => r.name)
            .join(', ');
          setStep(
            'track_ci',
            'warning',
            tr(
              lang,
              `配置已写入 GitHub，但后台任务异常：${failedNames}`,
              `設定已寫入 GitHub，但後台任務異常：${failedNames}`,
              `Config committed to GitHub, but workflow failed: ${failedNames}`
            )
          );
          emit({
            overall: 'error',
            percent: 100,
            headline: tr(
              lang,
              `配置已提交（${newCommitSha.slice(0, 7)}），但自动部署任务失败`,
              `設定已提交（${newCommitSha.slice(0, 7)}），但自動部署任務失敗`,
              `Committed (${newCommitSha.slice(0, 7)}), but automated workflow failed`
            ),
            errorMessage: failedNames,
            workflows: runs,
          });
          return state;
        }

        setStep(
          'track_ci',
          'running',
          tr(
            lang,
            `流水线执行中（已完成 ${completedCount} / ${runs.length}）…`,
            `流水線執行中（已完成 ${completedCount} / ${runs.length}）…`,
            `Workflows running (${completedCount} / ${runs.length} done)…`
          )
        );
        emit({ percent: pct, workflows: runs });
      }
    } catch {
      // 如果 Token 未开 Actions 读权限或暂时限流，不阻断已成功的 GitHub 提交
      setStep(
        'track_ci',
        'warning',
        tr(
          lang,
          '无法实时拉取 Actions 状态，配置已提交至 GitHub，后台会自动触发部署与 Gitee 同步。',
          '無法即時拉取 Actions 狀態，設定已提交至 GitHub，後台會自動觸發部署與 Gitee 同步。',
          'Cannot poll Actions status, but commit is live on GitHub and triggers deploy automatically.'
        )
      );
      emit({
        overall: 'success',
        percent: 100,
        headline: tr(
          lang,
          `已成功提交至 GitHub（${newCommitSha.slice(0, 7)}）`,
          `已成功提交至 GitHub（${newCommitSha.slice(0, 7)}）`,
          `Successfully pushed to GitHub (${newCommitSha.slice(0, 7)})`
        ),
        workflows: latestRuns,
      });
      return state;
    }
  }

  setStep(
    'track_ci',
    'warning',
    tr(
      lang,
      '配置已提交至 GitHub，后台部署仍在执行，可点击上方链接查看实时日志。',
      '設定已提交至 GitHub，後台部署仍在執行，可點擊上方連結查看即時日誌。',
      'Committed to GitHub; background workflows still running (open links to monitor).'
    )
  );
  emit({
    overall: 'success',
    percent: 100,
    headline: tr(
      lang,
      `已成功推送至 GitHub（${newCommitSha.slice(0, 7)}），部署在后台继续完成`,
      `已成功推送至 GitHub（${newCommitSha.slice(0, 7)}），部署在後台繼續完成`,
      `Pushed to GitHub (${newCommitSha.slice(0, 7)}); deployment finishing in background`
    ),
    workflows: latestRuns,
  });
  return state;
}
