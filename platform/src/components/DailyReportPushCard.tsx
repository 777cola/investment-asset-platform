import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  CheckSquare,
  Clock,
  CloudUpload,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Loader2,
  RefreshCw,
  Settings2,
  Square,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { ReportPreviewModal } from './ReportPreviewModal';
import { buildInvestorSlice } from '../core/vault';
import { triggerDownloadBlob } from '../core/storage';
import {
  clearGitHubSyncToken,
  loadGitHubSyncConfig,
  saveGitHubSyncConfig,
  syncReportSubscriptionsToGitHub,
  testGitHubConnection,
  type GitHubSyncConfig,
  type GitHubSyncProgress,
  type SyncStepStatus,
  type WorkflowRunStatus,
} from '../core/githubSync';
import { resolveInvestorRole, type PlatformDataV2 } from '../core/schema';
import type { I18nKey, Lang } from '../i18n/dict';
import { localizeInvestorName, tr } from '../i18n/localize';

interface DailyReportPushCardProps {
  data: PlatformDataV2;
  onUpdateData: (updater: (prev: PlatformDataV2) => PlatformDataV2, message?: string) => void;
  lang: Lang;
  t: (key: I18nKey) => string;
}

export function DailyReportPushCard({
  data,
  onUpdateData,
  lang,
  t,
}: DailyReportPushCardProps) {
  const [previewDailyInvestorId, setPreviewDailyInvestorId] = useState<string | null>(null);
  const [previewWeekly, setPreviewWeekly] = useState(false);

  // GitHub 自动推送配置（仅保存在当前浏览器 localStorage，绝不写入公开仓库）
  const [ghConfig, setGhConfig] = useState<GitHubSyncConfig>(loadGitHubSyncConfig);
  const [showGhSettings, setShowGhSettings] = useState(false);
  const [showToken, setShowToken] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<{ ok: boolean; message: string } | null>(null);

  // 实时上传与部署追踪状态
  const [syncProgress, setSyncProgress] = useState<GitHubSyncProgress | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const tokenInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const realInvestors = useMemo(() => data.investors.filter((i) => !i.demo), [data.investors]);

  const subs = data.settings.reportSubscriptions ?? {
    dailyInvestorIds: ['007', '001', '002'],
    includeFridayWeekly: true,
    sendTime: '19:00',
    language: 'zh' as const,
  };

  const enabledCount = realInvestors.filter((inv) => subs.dailyInvestorIds.includes(inv.id)).length;
  const isSyncing = syncProgress?.overall === 'running';
  const hasToken = Boolean(ghConfig.token.trim());

  const updateSubs = (patch: Partial<typeof subs>, toastMsg: string) => {
    onUpdateData(
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          reportSubscriptions: {
            ...subs,
            ...patch,
          },
        },
      }),
      toastMsg
    );
  };

  const toggleInvestor = (investorId: string) => {
    const set = new Set(subs.dailyInvestorIds);
    const willEnable = !set.has(investorId);
    if (willEnable) set.add(investorId);
    else set.delete(investorId);
    const nextIds = realInvestors.map((i) => i.id).filter((id) => set.has(id));
    const inv = realInvestors.find((i) => i.id === investorId);
    const invLabel = inv ? localizeInvestorName(inv.name, lang) : `#${investorId}`;
    updateSubs(
      { dailyInvestorIds: nextIds },
      willEnable
        ? tr(
            lang,
            `已为 ${invLabel} 开启每日微信日报推送`,
            `已為 ${invLabel} 開啟每日微信日報推送`,
            `Enabled daily WeChat report for ${invLabel}`
          )
        : tr(
            lang,
            `已为 ${invLabel} 关闭每日微信日报推送`,
            `已為 ${invLabel} 關閉每日微信日報推送`,
            `Disabled daily WeChat report for ${invLabel}`
          )
    );
  };

  const handleSelectAll = () => {
    updateSubs(
      { dailyInvestorIds: realInvestors.map((i) => i.id) },
      tr(
        lang,
        `已全选 ${realInvestors.length} 位投资人接收每日微信日报`,
        `已全選 ${realInvestors.length} 位投資人接收每日微信日報`,
        `Enabled daily WeChat reports for all ${realInvestors.length} investors`
      )
    );
  };

  const handleClearAll = () => {
    updateSubs(
      { dailyInvestorIds: [] },
      tr(lang, '已清空每日日报推送名单', '已清空每日日報推送名單', 'Cleared daily report recipients')
    );
  };

  const handleExportReportConfig = () => {
    const payload = {
      dailyInvestorIds: subs.dailyInvestorIds,
      includeFridayWeekly: subs.includeFridayWeekly,
      sendTime: subs.sendTime || '19:00',
      language: subs.language || 'zh',
      wechatTarget: 'weixin',
      wecomWebhookUrl: '',
      archiveRoot:
        '/Users/qjh/Library/Mobile Documents/com~apple~CloudDocs/QI JUNHAO/投资/投资日报与周报',
      updatedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    triggerDownloadBlob(blob, 'daily-report-config.json');
  };

  const handleGhConfigChange = (patch: Partial<GitHubSyncConfig>) => {
    const next = { ...ghConfig, ...patch };
    setGhConfig(next);
    saveGitHubSyncConfig(next);
    if (connResult) setConnResult(null);
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    setConnResult(null);
    try {
      saveGitHubSyncConfig(ghConfig);
      const res = await testGitHubConnection(ghConfig, lang);
      setConnResult({ ok: res.ok, message: res.message });
    } finally {
      setTestingConn(false);
    }
  };

  const handlePushToGitHub = async () => {
    if (isSyncing) return;
    if (!ghConfig.token.trim()) {
      setShowGhSettings(true);
      setConnResult({
        ok: false,
        message: tr(
          lang,
          '首次一键推送请先填入 GitHub Token（仅保存在当前浏览器本地，不会写入仓库）。',
          '首次一鍵推送請先填入 GitHub Token（僅保存在目前瀏覽器本機，不會寫入倉庫）。',
          'Enter your GitHub Token once to enable direct push (saved locally in this browser only).'
        ),
      });
      window.setTimeout(() => tokenInputRef.current?.focus(), 60);
      return;
    }

    saveGitHubSyncConfig(ghConfig);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const finalState = await syncReportSubscriptionsToGitHub({
      data,
      config: ghConfig,
      lang,
      signal: controller.signal,
      onProgress: (next) => setSyncProgress(next),
    });

    if (finalState.commitSha && finalState.updatedAt) {
      updateSubs(
        { updatedAt: finalState.updatedAt },
        finalState.overall === 'success'
          ? tr(
              lang,
              `推送配置已上传至 GitHub (${finalState.commitSha.slice(0, 7)})`,
              `推送設定已上傳至 GitHub (${finalState.commitSha.slice(0, 7)})`,
              `Push config committed to GitHub (${finalState.commitSha.slice(0, 7)})`
            )
          : tr(
              lang,
              `配置已提交 (${finalState.commitSha.slice(0, 7)})，请检查后台部署状态`,
              `設定已提交 (${finalState.commitSha.slice(0, 7)})，請檢查後台部署狀態`,
              `Config committed (${finalState.commitSha.slice(0, 7)}); check workflow status`
            )
      );
    }
  };

  const previewSlice = useMemo(() => {
    if (!previewDailyInvestorId) return null;
    const inv = data.investors.find((i) => i.id === previewDailyInvestorId);
    return inv ? buildInvestorSlice(data, inv) : null;
  }, [data, previewDailyInvestorId]);

  const roleShortLabel = (inv: (typeof realInvestors)[number]) => {
    const role = resolveInvestorRole(inv);
    if (role === 'fixed_protected') return { label: t('investorRoleProtected'), color: 'var(--up)' };
    if (role === 'aggregate') return { label: t('investorRoleAggregate'), color: 'var(--orange-500)' };
    return { label: t('investorRoleSelf'), color: 'var(--brand)' };
  };

  const renderStepIcon = (status: SyncStepStatus) => {
    if (status === 'running') {
      return <Loader2 size={14} className="animate-spin text-[var(--brand)] shrink-0" />;
    }
    if (status === 'success') {
      return <CheckCircle2 size={14} className="text-[var(--up)] shrink-0" />;
    }
    if (status === 'warning') {
      return <AlertTriangle size={14} className="text-[var(--warn)] shrink-0" />;
    }
    if (status === 'error') {
      return <XCircle size={14} className="text-[var(--down)] shrink-0" />;
    }
    return (
      <span
        className="inline-block h-2.5 w-2.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] shrink-0"
        style={{ margin: '2px' }}
      />
    );
  };

  const workflowBadgeMeta = (run: WorkflowRunStatus) => {
    if (run.status === 'completed') {
      if (run.conclusion === 'success' || run.conclusion === 'skipped') {
        return {
          label: tr(lang, '成功', '成功', 'Success'),
          color: 'var(--up)',
          bg: 'var(--up-bg)',
          border: 'var(--up-border)',
        };
      }
      return {
        label: tr(lang, '失败', '失敗', 'Failed'),
        color: 'var(--down)',
        bg: 'var(--down-bg)',
        border: 'var(--down-border)',
      };
    }
    if (run.status === 'in_progress') {
      return {
        label: tr(lang, '运行中', '執行中', 'Running'),
        color: 'var(--brand)',
        bg: 'var(--brand-soft)',
        border: 'var(--brand-border)',
      };
    }
    return {
      label: tr(lang, '排队中', '排隊中', 'Queued'),
      color: 'var(--warn)',
      bg: 'var(--warn-bg)',
      border: 'var(--warn-border)',
    };
  };

  return (
    <>
      <section className="kh-card p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Bell size={16} className="text-[var(--brand)] shrink-0" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                {tr(
                  lang,
                  '每日投资日报 · 微信推送名单设置',
                  '每日投資日報 · 微信推送名單設定',
                  'Daily Report Subscriptions · WeChat Push'
                )}
              </h2>
              <span className="num rounded-[6px] bg-[var(--brand-soft)] px-2 py-0.5 text-[0.7rem] font-semibold text-[var(--brand)]">
                {tr(
                  lang,
                  `已选 ${enabledCount} / ${realInvestors.length} 位`,
                  `已選 ${enabledCount} / ${realInvestors.length} 位`,
                  `${enabledCount} / ${realInvestors.length} Enabled`
                )}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              {tr(
                lang,
                `勾选需要每个交易日 ${subs.sendTime || '19:00'} 自动生成 PDF 并通过微信推送给您的投资人。点「修改并推送到 GitHub」会把最新名单加密提交到仓库并实时展示部署进度，本机 19:00 定时任务会自动同步这份名单。`,
                `勾選需要每個交易日 ${subs.sendTime || '19:00'} 自動產生 PDF 並透過微信推送給您的投資人。點「修改並推送到 GitHub」會把最新名單加密提交到倉庫並即時展示部署進度，本機 19:00 排程任務會自動同步這份名單。`,
                `Select which investors receive an automated ${subs.sendTime || '19:00'} trading-day PDF via WeChat. Click "Save & Push to GitHub" to commit the encrypted config directly with live progress; the 19:00 local pipeline pulls it automatically.`
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            <button
              type="button"
              onClick={handleSelectAll}
              disabled={isSyncing}
              className="kh-btn kh-btn-ghost kh-btn-sm"
            >
              <CheckSquare size={13} />
              <span>{tr(lang, '全选', '全選', 'Select All')}</span>
            </button>
            <button
              type="button"
              onClick={handleClearAll}
              disabled={isSyncing}
              className="kh-btn kh-btn-ghost kh-btn-sm"
            >
              <Square size={13} />
              <span>{tr(lang, '清空', '清空', 'Clear')}</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewWeekly(true)}
              className="kh-btn kh-btn-ghost kh-btn-sm"
            >
              <FileText size={13} />
              <span>{t('weeklyReportBtn')}</span>
            </button>
            <button
              type="button"
              onClick={handlePushToGitHub}
              disabled={isSyncing}
              className="kh-btn kh-btn-primary kh-btn-sm"
            >
              {isSyncing ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <CloudUpload size={13} />
              )}
              <span>
                {isSyncing
                  ? tr(lang, '正在推送到 GitHub…', '正在推送到 GitHub…', 'Pushing to GitHub…')
                  : tr(lang, '修改并推送到 GitHub', '修改並推送到 GitHub', 'Save & Push to GitHub')}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowGhSettings((v) => !v)}
              className="kh-btn kh-btn-ghost kh-btn-sm"
              title={tr(lang, '配置 GitHub Token 与目标仓库', '設定 GitHub Token 與目標倉庫', 'Configure GitHub Token & repo')}
            >
              <Settings2 size={13} />
              <span className="inline-flex items-center gap-1.5">
                <span>{tr(lang, 'GitHub 连接', 'GitHub 連線', 'GitHub Sync')}</span>
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ background: hasToken ? 'var(--up)' : 'var(--warn)' }}
                />
              </span>
            </button>
            <button
              type="button"
              onClick={handleExportReportConfig}
              className="kh-btn kh-btn-ghost kh-btn-sm"
              title={tr(lang, '离线备份为本地 JSON 文件', '離線備份為本機 JSON 檔案', 'Export Config JSON')}
              aria-label={tr(lang, '下载本地 JSON 备份', '下載本機 JSON 備份', 'Export Config JSON')}
            >
              <Download size={13} />
              <span>{tr(lang, '本地 JSON', '本機 JSON', 'Export Config JSON')}</span>
            </button>
          </div>
        </div>

        {/* GitHub 直连配置折叠面板（仅保存在本机浏览器） */}
        {showGhSettings && (
          <div className="kh-subcard mb-4 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <KeyRound size={14} className="text-[var(--brand)] shrink-0" />
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  {tr(
                    lang,
                    'GitHub 直推凭证设置（仅存在当前浏览器本地）',
                    'GitHub 直推憑證設定（僅存在目前瀏覽器本機）',
                    'GitHub Direct Push Credentials (Stored in This Browser Only)'
                  )}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="https://github.com/settings/personal-access-tokens/new"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[0.72rem] font-medium text-[var(--brand)] no-underline hover:underline"
                >
                  <span>{tr(lang, '生成 Fine-Grained Token', '產生 Fine-Grained Token', 'Create Fine-Grained PAT')}</span>
                  <ExternalLink size={11} />
                </a>
                <a
                  href="https://github.com/settings/tokens/new?scopes=public_repo&description=KaiHao+Daily+Report+Sync"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[0.72rem] font-medium text-[var(--text-secondary)] no-underline hover:text-[var(--brand)] hover:underline"
                >
                  <span>{tr(lang, '生成 Classic Token (public_repo)', '產生 Classic Token (public_repo)', 'Create Classic Token')}</span>
                  <ExternalLink size={11} />
                </a>
                <button
                  type="button"
                  onClick={() => setShowGhSettings(false)}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] border-0 bg-transparent text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
                  aria-label={t('close')}
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            <div className="mb-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-[0.71rem] leading-relaxed text-[var(--text-secondary)]">
              {tr(
                lang,
                '权限提示：Fine-Grained Token 需在 Repository access 选「Only select repositories → investment-asset-platform」（不要保留默认的 Public Repositories read-only），再把 Repository permissions → Contents 设为 Read and write。若用右侧 Classic Token 链接，直接拉到底生成即可（已自动预勾 public_repo）。',
                '權限提示：Fine-Grained Token 需在 Repository access 選「Only select repositories → investment-asset-platform」（不要保留預設的 Public Repositories read-only），再把 Repository permissions → Contents 設為 Read and write。若用右側 Classic Token 連結，直接拉到底產生即可（已自動預勾 public_repo）。',
                'Permission tip: For Fine-Grained PATs, switch Repository access from "Public Repositories (read-only)" to "Only select repositories -> investment-asset-platform", then set Repository permissions -> Contents to "Read and write". Or use the Classic Token link (pre-checks public_repo).'
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[1fr_1.3fr_0.7fr_1.8fr] items-end">
              <div>
                <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                  {tr(lang, '仓库所有者', '倉庫擁有者', 'Owner')}
                </label>
                <input
                  type="text"
                  className="kh-input h-9 text-xs num"
                  value={ghConfig.owner}
                  onChange={(e) => handleGhConfigChange({ owner: e.target.value })}
                  placeholder="777cola"
                />
              </div>
              <div>
                <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                  {tr(lang, '仓库名', '倉庫名', 'Repository')}
                </label>
                <input
                  type="text"
                  className="kh-input h-9 text-xs num"
                  value={ghConfig.repo}
                  onChange={(e) => handleGhConfigChange({ repo: e.target.value })}
                  placeholder="investment-asset-platform"
                />
              </div>
              <div>
                <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                  {tr(lang, '分支', '分支', 'Branch')}
                </label>
                <input
                  type="text"
                  className="kh-input h-9 text-xs num"
                  value={ghConfig.branch}
                  onChange={(e) => handleGhConfigChange({ branch: e.target.value })}
                  placeholder="main"
                />
              </div>
              <div>
                <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                  {tr(
                    lang,
                    'GitHub Token（需 Contents: Read and write）',
                    'GitHub Token（需 Contents: Read and write）',
                    'GitHub Token (Contents: Read & write)'
                  )}
                </label>
                <div className="relative">
                  <input
                    ref={tokenInputRef}
                    type={showToken ? 'text' : 'password'}
                    className="kh-input h-9 text-xs num"
                    style={{ paddingRight: '34px' }}
                    value={ghConfig.token}
                    onChange={(e) => handleGhConfigChange({ token: e.target.value })}
                    placeholder="github_pat_... / ghp_..."
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((v) => !v)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-[6px] border-0 bg-transparent text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
                    aria-label={tr(lang, '显示或隐藏 Token', '顯示或隱藏 Token', 'Toggle token visibility')}
                  >
                    {showToken ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleTestConnection}
                  disabled={testingConn || !hasToken}
                  className="kh-btn kh-btn-ghost kh-btn-sm"
                >
                  {testingConn ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                  <span>{tr(lang, '测试连接', '測試連線', 'Test Connection')}</span>
                </button>
                {hasToken && (
                  <button
                    type="button"
                    onClick={() => {
                      clearGitHubSyncToken();
                      setGhConfig((prev) => ({ ...prev, token: '' }));
                      setConnResult(null);
                    }}
                    className="kh-btn kh-btn-danger kh-btn-sm"
                  >
                    <Trash2 size={12} />
                    <span>{tr(lang, '清除本地 Token', '清除本機 Token', 'Clear Token')}</span>
                  </button>
                )}
              </div>
              <span className="text-[0.7rem] text-[var(--text-tertiary)]">
                {tr(
                  lang,
                  '推送内容全程经本地 AES-256-GCM 加密写入 data/vault/，仓库内不保存任何明文。',
                  '推送內容全程經本機 AES-256-GCM 加密寫入 data/vault/，倉庫內不保存任何明文。',
                  'Payload is encrypted locally with AES-256-GCM into data/vault/; zero plaintext is uploaded.'
                )}
              </span>
            </div>

            {connResult && (
              <div
                className="kh-squircle mt-2.5 flex items-start gap-2 rounded-[8px] border px-3 py-2 text-xs font-medium"
                style={{
                  background: connResult.ok ? 'var(--up-bg)' : 'var(--down-bg)',
                  borderColor: connResult.ok ? 'var(--up-border)' : 'var(--down-border)',
                  color: connResult.ok ? 'var(--up)' : 'var(--down)',
                }}
              >
                {connResult.ok ? (
                  <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
                ) : (
                  <XCircle size={14} className="mt-0.5 shrink-0" />
                )}
                <span className="leading-relaxed break-words">{connResult.message}</span>
              </div>
            )}
          </div>
        )}

        {/* 实时推送与部署进度面板 */}
        {syncProgress && (
          <div
            role="status"
            aria-live="polite"
            className="kh-subcard mb-4 p-4"
            style={{
              borderColor:
                syncProgress.overall === 'success'
                  ? 'var(--up-border)'
                  : syncProgress.overall === 'error'
                    ? 'var(--down-border)'
                    : 'var(--brand-border)',
              background:
                syncProgress.overall === 'success'
                  ? 'var(--up-bg)'
                  : syncProgress.overall === 'error'
                    ? 'var(--down-bg)'
                    : 'var(--surface-2)',
            }}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                {syncProgress.overall === 'running' ? (
                  <Loader2 size={16} className="mt-0.5 animate-spin text-[var(--brand)] shrink-0" />
                ) : syncProgress.overall === 'success' ? (
                  <CheckCircle2 size={16} className="mt-0.5 text-[var(--up)] shrink-0" />
                ) : (
                  <XCircle size={16} className="mt-0.5 text-[var(--down)] shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)] leading-snug">
                      {syncProgress.headline}
                    </span>
                    <span className="num text-[0.7rem] font-semibold text-[var(--text-secondary)]">
                      {syncProgress.percent}%
                    </span>
                    {syncProgress.commitSha && syncProgress.commitUrl && (
                      <a
                        href={syncProgress.commitUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="num inline-flex items-center gap-1 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[0.68rem] font-semibold text-[var(--brand)] no-underline hover:underline"
                      >
                        <span>{syncProgress.commitSha.slice(0, 7)}</span>
                        <ExternalLink size={10} />
                      </a>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {syncProgress.overall === 'running' && syncProgress.commitSha && (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="kh-btn kh-btn-ghost kh-btn-sm text-xs"
                  >
                    {tr(lang, '后台继续', '後台繼續', 'Run in Background')}
                  </button>
                )}
                {syncProgress.overall === 'error' && (
                  <button
                    type="button"
                    onClick={handlePushToGitHub}
                    className="kh-btn kh-btn-ghost kh-btn-sm text-xs"
                  >
                    <RefreshCw size={12} />
                    <span>{tr(lang, '重试', '重試', 'Retry')}</span>
                  </button>
                )}
                {syncProgress.overall !== 'running' && (
                  <button
                    type="button"
                    onClick={() => setSyncProgress(null)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] border-0 bg-transparent text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
                    aria-label={t('close')}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* 连续进度条 */}
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface)] border border-[var(--border-subtle)]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(4, Math.min(100, syncProgress.percent))}%`,
                  background:
                    syncProgress.overall === 'success'
                      ? 'var(--up)'
                      : syncProgress.overall === 'error'
                        ? 'var(--down)'
                        : 'var(--brand)',
                }}
              />
            </div>

            {/* 4 步实时阶段明细 */}
            <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {syncProgress.steps.map((step) => (
                <div
                  key={step.id}
                  className="kh-squircle flex items-start gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-2 text-xs min-w-0"
                >
                  <div className="mt-0.5">{renderStepIcon(step.status)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-[var(--text-primary)] leading-snug">
                      {step.label}
                    </div>
                    {step.detail && (
                      <div
                        className="mt-0.5 text-[0.7rem] leading-snug break-words"
                        style={{
                          color:
                            step.status === 'error'
                              ? 'var(--down)'
                              : step.status === 'warning'
                                ? 'var(--warn)'
                                : 'var(--text-tertiary)',
                        }}
                      >
                        {step.detail}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* GitHub Actions 实时流水线状态标签 */}
            {syncProgress.workflows.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {syncProgress.workflows.map((run) => {
                  const meta = workflowBadgeMeta(run);
                  return (
                    <a
                      key={run.id}
                      href={run.url}
                      target="_blank"
                      rel="noreferrer"
                      className="kh-squircle inline-flex items-center gap-1.5 rounded-[7px] border px-2.5 py-1 text-[0.7rem] font-semibold no-underline transition-opacity hover:opacity-85"
                      style={{
                        color: meta.color,
                        background: meta.bg,
                        borderColor: meta.border,
                      }}
                    >
                      {run.status !== 'completed' && <Loader2 size={11} className="animate-spin" />}
                      <span>{run.name}</span>
                      <span>· {meta.label}</span>
                      <ExternalLink size={10} />
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 投资人勾选卡片矩阵 */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 2xl:grid-cols-3">
          {realInvestors.map((inv) => {
            const checked = subs.dailyInvestorIds.includes(inv.id);
            const roleMeta = roleShortLabel(inv);
            return (
              <div
                key={inv.id}
                className="kh-subcard flex items-center justify-between gap-2.5 px-3.5 py-2.5 transition-colors min-w-0"
                style={{
                  borderColor: checked ? 'var(--brand-border)' : 'var(--border-subtle)',
                  background: checked ? 'var(--brand-soft)' : 'var(--surface-2)',
                }}
              >
                <label className="flex flex-1 cursor-pointer items-center gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleInvestor(inv.id)}
                    className="h-4 w-4 shrink-0 accent-[var(--brand)] cursor-pointer"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="text-[0.84rem] font-bold text-[var(--text-primary)] leading-snug">
                        {localizeInvestorName(inv.name, lang)}
                      </span>
                      <span className="num text-[0.7rem] text-[var(--text-tertiary)]">
                        #{inv.id}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.68rem]">
                      <span className="kh-status-dot" style={{ color: roleMeta.color }}>
                        {roleMeta.label}
                      </span>
                      {inv.fixedRate != null && (
                        <span className="num text-[var(--text-tertiary)]">
                          · {(inv.fixedRate * 100).toFixed(2)}%
                        </span>
                      )}
                    </div>
                  </div>
                </label>

                <button
                  type="button"
                  onClick={() => setPreviewDailyInvestorId(inv.id)}
                  className="kh-btn kh-btn-ghost kh-btn-sm shrink-0 px-2.5 text-xs"
                  title={tr(
                    lang,
                    '预览该投资人日报 PDF',
                    '預覽該投資人日報 PDF',
                    'Preview investor daily PDF'
                  )}
                >
                  <FileText size={12} />
                  <span>{tr(lang, '预览', '預覽', 'Preview')}</span>
                </button>
              </div>
            );
          })}
        </div>

        {/* 底部周报与语言选项 + 自动同步说明 */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={subs.includeFridayWeekly}
                onChange={() =>
                  updateSubs(
                    { includeFridayWeekly: !subs.includeFridayWeekly },
                    tr(
                      lang,
                      '已更新周五管理人周报推送开关',
                      '已更新週五管理人週報推送開關',
                      'Updated Friday weekly report toggle'
                    )
                  )
                }
                className="h-4 w-4 shrink-0 accent-[var(--brand)] cursor-pointer"
              />
              <span>
                {tr(
                  lang,
                  '每周五 19:00 附带推送管理人投资周报（双页 PDF）',
                  '每週五 19:00 附帶推送管理人投資週報（雙頁 PDF）',
                  'Include 2-page Admin Weekly Report on Fridays at 19:00'
                )}
              </span>
            </label>

            <div className="inline-flex items-center gap-1.5">
              <Clock size={12} className="text-[var(--text-tertiary)] shrink-0" />
              <span className="text-[var(--text-tertiary)]">
                {tr(lang, '报表语言', '報表語言', 'PDF Lang')}:
              </span>
              <div className="kh-segmented" style={{ padding: '2px', borderRadius: '8px' }}>
                {(['zh', 'zh-hant', 'en'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() =>
                      updateSubs(
                        { language: l },
                        tr(lang, '已切换日报导出语言', '已切換日報匯出語言', 'Updated report language')
                      )
                    }
                    className={`kh-segmented-btn h-6 px-2 text-[0.7rem] ${subs.language === l ? 'is-active' : ''}`}
                    style={{ borderRadius: '6px' }}
                  >
                    {l === 'zh' ? '简' : l === 'zh-hant' ? '繁' : 'EN'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <span className="text-[0.7rem] text-[var(--text-tertiary)] break-words">
            {subs.updatedAt ? (
              <>
                {tr(lang, '最近同步时间：', '最近同步時間：', 'Last synced: ')}
                <span className="num">{subs.updatedAt.slice(0, 16).replace('T', ' ')} UTC</span>
              </>
            ) : (
              <>
                {tr(
                  lang,
                  '点击「修改并推送到 GitHub」即可云端同步，也可导出本地 ',
                  '點擊「修改並推送到 GitHub」即可雲端同步，也可匯出本機 ',
                  'Push directly to GitHub above, or download local '
                )}
                <code className="num break-all">daily-report-config.json</code>
              </>
            )}
          </span>
        </div>
      </section>

      {previewSlice && (
        <ReportPreviewModal
          mode="daily"
          slice={previewSlice}
          lang={lang}
          onClose={() => setPreviewDailyInvestorId(null)}
        />
      )}

      {previewWeekly && (
        <ReportPreviewModal
          mode="weekly"
          data={data}
          lang={lang}
          onClose={() => setPreviewWeekly(false)}
        />
      )}
    </>
  );
}
