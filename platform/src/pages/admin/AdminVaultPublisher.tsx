import React, { useMemo, useRef, useState } from 'react';
import {
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  KeyRound,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import {
  computeReconciliationReport,
  fmtCurrency,
  fmtCurrencyExact,
  todayIso,
} from '../../core/finance';
import { createOrRewrapVaultEnrollment, sha256Hex } from '../../core/crypto';
import { buildInvestorSlice, exportVaultReleaseZip } from '../../core/vault';
import { ReportPreviewModal } from '../../components/ReportPreviewModal';
import {
  clearAdminDraft,
  exportV2JsonBackup,
  generateNextInvestorId,
  generateUniqueId,
  parseImportedInvestorsExcel,
  parseImportedPlatformJson,
  triggerDownloadBlob,
} from '../../core/storage';
import type { InvestorV2, PlatformDataV2 } from '../../core/schema';
import type { I18nKey, Lang } from '../../i18n/dict';
import { localizeInvestorName, tr } from '../../i18n/localize';

interface AdminVaultPublisherProps {
  data: PlatformDataV2;
  onUpdateData: (updater: (prev: PlatformDataV2) => PlatformDataV2, message?: string) => void;
  hasUnsavedDraft: boolean;
  onDiscardDraft: () => void;
  lang?: Lang;
  t: (key: I18nKey) => string;
}

export function AdminVaultPublisher({
  data,
  onUpdateData,
  hasUnsavedDraft,
  onDiscardDraft,
  lang = 'zh',
  t,
}: AdminVaultPublisherProps) {
  const [buildingZip, setBuildingZip] = useState(false);
  const [enrollTarget, setEnrollTarget] = useState<{
    role: 'admin' | 'investor';
    id: string;
    label: string;
  } | null>(null);
  const [enrollPassword, setEnrollPassword] = useState('');
  const [enrolling, setEnrolling] = useState(false);

  const [snapshotInput, setSnapshotInput] = useState(data.snapshotDate);
  const [previewDailyInvestorId, setPreviewDailyInvestorId] = useState<string | null>(null);
  const [previewWeekly, setPreviewWeekly] = useState(false);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const excelInputRef = useRef<HTMLInputElement | null>(null);

  const realInvestors = useMemo(() => data.investors.filter((i) => !i.demo), [data.investors]);
  const reconciliation = useMemo(() => computeReconciliationReport(data), [data]);

  const subs = data.settings.reportSubscriptions ?? {
    dailyInvestorIds: ['007', '001'],
    includeFridayWeekly: true,
    sendTime: '19:00',
    language: 'zh' as const,
  };

  const toggleDailyInvestor = (investorId: string) => {
    const set = new Set(subs.dailyInvestorIds);
    if (set.has(investorId)) set.delete(investorId);
    else set.add(investorId);
    const nextIds = realInvestors.map((i) => i.id).filter((id) => set.has(id));
    onUpdateData(
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          reportSubscriptions: {
            ...subs,
            dailyInvestorIds: nextIds,
          },
        },
      }),
      tr(lang, '已更新每日日报推送名单', '已更新每日日報推送名單', 'Updated daily report recipients')
    );
  };

  const toggleFridayWeekly = () => {
    onUpdateData(
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          reportSubscriptions: {
            ...subs,
            includeFridayWeekly: !subs.includeFridayWeekly,
          },
        },
      }),
      tr(lang, '已更新周五周报推送开关', '已更新週五週報推送開關', 'Updated Friday weekly report setting')
    );
  };

  const handleExportReportConfig = () => {
    const payload = {
      dailyInvestorIds: subs.dailyInvestorIds,
      includeFridayWeekly: subs.includeFridayWeekly,
      sendTime: subs.sendTime,
      language: subs.language,
      wechatTarget: 'weixin',
      updatedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    triggerDownloadBlob(blob, 'daily-report-config.json');
  };

  const previewSlice = useMemo(() => {
    if (!previewDailyInvestorId) return null;
    const inv = data.investors.find((i) => i.id === previewDailyInvestorId);
    return inv ? buildInvestorSlice(data, inv) : null;
  }, [data, previewDailyInvestorId]);

  const totalAccounts = data.adminUsers.length + realInvestors.length;
  const enrolledAccounts =
    data.adminUsers.filter((a) => Boolean(a.vault)).length +
    realInvestors.filter((i) => Boolean(i.vault)).length;

  const handleEnrollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollTarget || enrollPassword.trim().length < 6) return;
    setEnrolling(true);
    try {
      const pwd = enrollPassword.trim();
      const legacyHash = await sha256Hex(pwd);

      if (enrollTarget.role === 'admin') {
        const admin = data.adminUsers.find((a) => a.id === enrollTarget.id);
        const slotId =
          admin?.vault?.slotId || `adm-${Math.random().toString(16).slice(2, 10)}`;
        const vault = await createOrRewrapVaultEnrollment(slotId, pwd, admin?.vault?.dekB64);
        onUpdateData(
          (prev) => ({
            ...prev,
            adminUsers: prev.adminUsers.map((a) =>
              a.id === enrollTarget.id ? { ...a, vault, legacyPasswordHash: '' } : a
            ),
          }),
          tr(
            lang,
            `已为管理员 ${enrollTarget.label} 生成独立口令 AES-GCM 密钥信封`,
            `已為管理員 ${enrollTarget.label} 產生獨立口令 AES-GCM 金鑰信封`,
            `Generated independent AES-GCM vault envelope for admin ${enrollTarget.label}`
          )
        );
      } else {
        const inv = data.investors.find((i) => i.id === enrollTarget.id);
        const slotId =
          inv?.vault?.slotId || `inv-${Math.random().toString(16).slice(2, 10)}`;
        const vault = await createOrRewrapVaultEnrollment(slotId, pwd, inv?.vault?.dekB64);
        onUpdateData(
          (prev) => ({
            ...prev,
            investors: prev.investors.map((i) =>
              i.id === enrollTarget.id ? { ...i, vault, legacyPasswordHash: '' } : i
            ),
          }),
          tr(
            lang,
            `已为投资人 ${enrollTarget.label} 生成独立口令 AES-GCM 密钥信封`,
            `已為投資人 ${enrollTarget.label} 產生獨立口令 AES-GCM 金鑰信封`,
            `Generated independent AES-GCM vault envelope for investor ${enrollTarget.label}`
          )
        );
      }
      setEnrollTarget(null);
      setEnrollPassword('');
    } finally {
      setEnrolling(false);
    }
  };

  const handleBuildVaultZip = async () => {
    if (enrolledAccounts === 0) {
      alert(
        tr(
          lang,
          '请先至少为管理员账号设置加密口令，再生成加密发布包。',
          '請先至少為管理員帳號設定加密口令，再產生加密發布包。',
          'Enroll at least one admin account before building the vault release bundle.'
        )
      );
      return;
    }
    setBuildingZip(true);
    try {
      const { blob, bundle } = await exportVaultReleaseZip(data);
      // 同步 manifestSalt 回主库，保持后续更新检索指纹稳定
      onUpdateData(
        (prev) => ({
          ...prev,
          settings: { ...prev.settings, manifestSalt: bundle.manifest.manifestSalt },
        }),
        tr(
          lang,
          `加密发布包已生成（已加密 ${bundle.enrolledCount} 个账号${
            bundle.pendingCount > 0 ? `，另有 ${bundle.pendingCount} 个账号待设置口令` : ''
          }）`,
          `加密發布包已產生（已加密 ${bundle.enrolledCount} 個帳號${
            bundle.pendingCount > 0 ? `，另有 ${bundle.pendingCount} 個帳號待設定口令` : ''
          }）`,
          `Encrypted vault bundle ready (${bundle.enrolledCount} enrolled${
            bundle.pendingCount > 0 ? `, ${bundle.pendingCount} pending` : ''
          })`
        )
      );
      triggerDownloadBlob(blob, `kaihao-vault-release-${data.snapshotDate || todayIso()}.zip`);
    } finally {
      setBuildingZip(false);
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const upgraded = parseImportedPlatformJson(text);
      onUpdateData(
        () => upgraded,
        tr(
          lang,
          '已导入并自动转换为 v2 账务数据结构',
          '已匯入並自動轉換為 v2 帳務資料結構',
          'Imported and converted to v2 accounting schema'
        )
      );
      setSnapshotInput(upgraded.snapshotDate);
    } catch (err) {
      alert(
        `${tr(lang, 'JSON 导入失败：', 'JSON 匯入失敗：', 'JSON import failed: ')}${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const rows = await parseImportedInvestorsExcel(buf);
      const created: InvestorV2[] = [];
      const existingIds = data.investors.map((i) => i.id);
      for (const row of rows) {
        const newId = generateNextInvestorId([...existingIds, ...created.map((c) => c.id)]);
        const slotId = `inv-${Math.random().toString(16).slice(2, 10)}`;
        const vault = await createOrRewrapVaultEnrollment(slotId, row.password);
        const legacyHash = await sha256Hex(row.password);
        created.push({
          id: newId,
          name: row.name,
          usernames: [],
          legacyPasswordHash: legacyHash,
          vault,
          joinedAt: todayIso(),
          lastReview: todayIso(),
          fixedRate: null,
          rateUpdatedAt: null,
          demo: false,
          fundFlow: [],
          positionLots: [],
          notices: [
            {
              id: generateUniqueId('NTC'),
              date: todayIso(),
              title: tr(lang, 'Excel 批量导入', 'Excel 批次匯入', 'Batch Excel Import'),
              detail: tr(
                lang,
                '账户通过 Excel 导入并已完成独立密钥初始化。',
                '帳戶透過 Excel 匯入並已完成獨立金鑰初始化。',
                'Imported via Excel with independent vault key initialized.'
              ),
            },
          ],
        });
      }
      onUpdateData(
        (prev) => ({ ...prev, investors: [...created, ...prev.investors] }),
        tr(
          lang,
          `已从 Excel 导入 ${created.length} 位投资者`,
          `已從 Excel 匯入 ${created.length} 位投資者`,
          `Imported ${created.length} investors from Excel`
        )
      );
    } catch (err) {
      alert(
        `${tr(lang, 'Excel 导入失败：', 'Excel 匯入失敗：', 'Excel import failed: ')}${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      e.target.value = '';
    }
  };

  const renderVaultBadge = (vault?: { kdfInput?: 'password' | 'sha256-hex' } | null) => {
    if (!vault) {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--warn)]">
          <ShieldAlert size={14} /> {t('notEnrolled')}
        </span>
      );
    }
    if (vault.kdfInput === 'sha256-hex') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--warn)]">
          <ShieldAlert size={14} /> {t('enrolledLegacyHash')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--up)]">
        <ShieldCheck size={14} /> {t('enrolled')}
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[1.35rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-tight">
            {t('navAdminVault')}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-tertiary)]">
            {tr(
              lang,
              `纯静态分人加密发布台 · 已入库 ${enrolledAccounts} / ${totalAccounts} 个账号`,
              `純靜態分人加密發布台 · 已入庫 ${enrolledAccounts} / ${totalAccounts} 個帳號`,
              `Static per-user encrypted publisher · ${enrolledAccounts} / ${totalAccounts} accounts enrolled`
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={buildingZip}
          onClick={handleBuildVaultZip}
          className="kh-btn kh-btn-primary"
        >
          <Download size={15} />
          <span>{buildingZip ? t('loading') : t('downloadVaultZip')}</span>
        </button>
      </div>

      {/* 分人加密库状态 */}
      <section className="kh-card p-5">
        <div className="mb-4">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            {t('vaultStatusTitle')}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            {t('vaultStatusSub')}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="kh-table">
            <thead>
              <tr>
                <th>{tr(lang, '角色', '角色', 'Role')}</th>
                <th>{tr(lang, '账号 / 姓名', '帳號 / 姓名', 'Account / Name')}</th>
                <th>{t('status')}</th>
                <th>{tr(lang, '加密分片 ID', '加密分片 ID', 'Vault Slot ID')}</th>
                <th className="text-right">{t('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {data.adminUsers.map((adm) => (
                <tr key={adm.id}>
                  <td>
                    <span className="rounded bg-[var(--warn-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--warn)]">
                      {tr(lang, '管理员', '管理員', 'Admin')}
                    </span>
                  </td>
                  <td className="font-semibold">
                    {localizeInvestorName(adm.name, lang)}{' '}
                    <span className="num text-xs text-[var(--text-tertiary)]">({adm.username})</span>
                  </td>
                  <td>{renderVaultBadge(adm.vault)}</td>
                  <td className="num text-xs text-[var(--text-tertiary)]">
                    {adm.vault?.slotId || '-'}
                  </td>
                  <td className="text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setEnrollTarget({ role: 'admin', id: adm.id, label: adm.name });
                        setEnrollPassword('');
                      }}
                      className="kh-btn kh-btn-ghost kh-btn-sm"
                    >
                      <KeyRound size={13} />
                      <span>{t('setVaultPassword')}</span>
                    </button>
                  </td>
                </tr>
              ))}
              {realInvestors.map((inv) => (
                <tr key={inv.id}>
                  <td>
                    <span className="rounded bg-[var(--info-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--blue-500)]">
                      {tr(lang, '投资人', '投資人', 'Investor')}
                    </span>
                  </td>
                  <td className="font-semibold">
                    {localizeInvestorName(inv.name, lang)}{' '}
                    <span className="num text-xs text-[var(--text-tertiary)]">#{inv.id}</span>
                  </td>
                  <td>{renderVaultBadge(inv.vault)}</td>
                  <td className="num text-xs text-[var(--text-tertiary)]">
                    {inv.vault?.slotId || '-'}
                  </td>
                  <td className="text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setEnrollTarget({ role: 'investor', id: inv.id, label: inv.name });
                        setEnrollPassword('');
                      }}
                      className="kh-btn kh-btn-ghost kh-btn-sm"
                    >
                      <KeyRound size={13} />
                      <span>{t('setVaultPassword')}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="kh-subcard mt-4 p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          <strong>{tr(lang, '发布步骤：', '發布步驟：', 'Publish Steps: ')}</strong>
          {tr(
            lang,
            '1. 为上方所有账号点一次「设置 / 重设口令」生成独立口令 DEK 信封（兼容旧口令加密的账号也可在此重设升级；之后日常改估值或录流水无需再输入投资人密码）。2. 点击右上角「生成并下载加密发布包 (.zip)」，解压覆盖到仓库 data/ 目录。3. 确认仓库中不含旧版明文 data/latest.json 后执行 git push，站点即运行在零明文分人加密模式。',
            '1. 為上方所有帳號點一次「設定 / 重設口令」產生獨立口令 DEK 信封（相容舊口令加密的帳號也可在此重設升級；之後日常改估值或錄流水無需再輸入投資人密碼）。2. 點擊右上角「產生並下載加密發布包 (.zip)」，解壓覆蓋到倉庫 data/ 目錄。3. 確認倉庫中不含舊版明文 data/latest.json 後執行 git push，站點即運行在零明文分人加密模式。',
            '1. Click "Set / Reset Password" once per account to wrap its isolated 256-bit DEK (legacy-hash accounts can also be upgraded here; future valuation updates never require investor passwords). 2. Click "Build & Download Vault (.zip)" and extract into data/. 3. Ensure plaintext data/latest.json is removed before git push.'
          )}
        </div>
      </section>

      {/* 投资日报 / 周报订阅名单与快速预览 */}
      <section className="kh-card p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
              <Clock size={16} className="text-[var(--brand)]" />
              <span>
                {tr(
                  lang,
                  '每日投资日报推送名单与报告预览',
                  '每日投資日報推送名單與報告預覽',
                  'Daily Report Subscriptions & Report Preview'
                )}
              </span>
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              {tr(
                lang,
                '自主勾选每个交易日 19:00 自动生成并推送至微信的投资人日报名单，也可以随时点击预览任意投资人日报或管理人周报。',
                '自主勾選每個交易日 19:00 自動產生並推送至微信的投資人日報名單，也可以隨時點擊預覽任意投資人日報或管理人週報。',
                'Choose which investors receive automated 19:00 trading-day PDF reports via WeChat, or preview any daily/weekly PDF on demand.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
              onClick={handleExportReportConfig}
              className="kh-btn kh-btn-primary kh-btn-sm"
            >
              <Download size={13} />
              <span>
                {tr(lang, '导出推送配置 JSON', '匯出推送設定 JSON', 'Export Config JSON')}
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {realInvestors.map((inv) => {
            const checked = subs.dailyInvestorIds.includes(inv.id);
            return (
              <div
                key={inv.id}
                className="kh-subcard flex items-center justify-between gap-2 px-3.5 py-2.5"
              >
                <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleDailyInvestor(inv.id)}
                    className="h-4 w-4 accent-[var(--brand)]"
                  />
                  <span>
                    {localizeInvestorName(inv.name, lang)}{' '}
                    <span className="num text-xs text-[var(--text-tertiary)]">#{inv.id}</span>
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => setPreviewDailyInvestorId(inv.id)}
                  className="kh-btn kh-btn-ghost kh-btn-sm px-2 text-xs"
                >
                  <FileText size={12} />
                  <span>{tr(lang, '预览', '預覽', 'Preview')}</span>
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3 text-xs text-[var(--text-secondary)]">
          <label className="flex cursor-pointer items-center gap-2 font-medium text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={subs.includeFridayWeekly}
              onChange={toggleFridayWeekly}
              className="h-4 w-4 accent-[var(--brand)]"
            />
            <span>
              {tr(
                lang,
                '每周五 19:00 自动附带生成管理人投资周报（双页 PDF）',
                '每週五 19:00 自動附帶產生管理人投資週報（雙頁 PDF）',
                'Include 2-page Admin Weekly Report every Friday at 19:00'
              )}
            </span>
          </label>
          <span className="num text-[var(--text-tertiary)]">
            {tr(
              lang,
              `已选 ${subs.dailyInvestorIds.length} 位投资人 · 本地配置路径 platform/.local/daily-report-config.json`,
              `已選 ${subs.dailyInvestorIds.length} 位投資人 · 本機設定路徑 platform/.local/daily-report-config.json`,
              `${subs.dailyInvestorIds.length} selected · Local file: platform/.local/daily-report-config.json`
            )}
          </span>
        </div>
      </section>

      {/* 新旧账务口径对账审计表 */}
      <section className="kh-card p-5">
        <h2 className="text-base font-bold text-[var(--text-primary)]">
          {t('reconciliationTitle')}
        </h2>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{t('reconciliationSub')}</p>
        <div className="mt-3 overflow-x-auto">
          <table className="kh-table">
            <thead>
              <tr>
                <th>{tr(lang, '投资人', '投資人', 'Investor')}</th>
                <th className="text-right">{t('totalInvested')}</th>
                <th className="text-right">{t('legacyVal')}</th>
                <th className="text-right">{t('v2Val')}</th>
                <th className="text-right">{t('diff')}</th>
                <th className="text-right">{t('legacyInt')}</th>
                <th className="text-right">{t('v2Int')}</th>
                <th className="text-right">{t('diff')}</th>
              </tr>
            </thead>
            <tbody>
              {reconciliation.map((row) => (
                <tr key={row.investorId}>
                  <td className="font-semibold">
                    {localizeInvestorName(row.investorName, lang)}{' '}
                    <span className="num text-xs text-[var(--text-tertiary)]">
                      #{row.investorId}
                    </span>
                  </td>
                  <td className="num text-right">{fmtCurrency(row.netInvested)}</td>
                  <td className="num text-right text-[var(--text-secondary)]">
                    {fmtCurrency(row.legacyValuation)}
                  </td>
                  <td className="num text-right font-semibold">{fmtCurrency(row.v2Valuation)}</td>
                  <td className="num text-right text-xs text-[var(--text-secondary)]">
                    {row.valuationDiff >= 0 ? '+' : ''}
                    {fmtCurrency(row.valuationDiff)}
                  </td>
                  <td className="num text-right text-[var(--text-secondary)]">
                    {fmtCurrencyExact(row.legacyAccruedInterest)}
                  </td>
                  <td className="num text-right font-semibold text-[var(--blue-500)]">
                    {fmtCurrencyExact(row.v2SegmentedInterest)}
                  </td>
                  <td
                    className="num text-right text-xs font-semibold"
                    style={{ color: row.interestDiff >= 0 ? 'var(--up)' : 'var(--orange-500)' }}
                  >
                    {row.interestDiff >= 0 ? '+' : ''}
                    {fmtCurrencyExact(row.interestDiff)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 快照日期、备份与导入 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="kh-card p-5">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">{t('snapshotLabel')}</h3>
          <div className="mt-3 flex items-center gap-2">
            <input
              type="date"
              className="kh-input h-9 w-44 num"
              value={snapshotInput}
              onChange={(e) => setSnapshotInput(e.target.value)}
            />
            <button
              type="button"
              onClick={() =>
                onUpdateData(
                  (prev) => ({ ...prev, snapshotDate: snapshotInput }),
                  tr(
                    lang,
                    `已更新数据基准日为 ${snapshotInput}`,
                    `已更新資料基準日為 ${snapshotInput}`,
                    `Updated snapshot date to ${snapshotInput}`
                  )
                )
              }
              className="kh-btn kh-btn-primary kh-btn-sm"
            >
              {t('save')}
            </button>
          </div>
          {hasUnsavedDraft && (
            <div className="mt-4 pt-3 border-t border-[var(--border)] flex items-center justify-between gap-2">
              <span className="text-xs text-[var(--warn)]">
                {tr(
                  lang,
                  '当前浏览器保存了本地草稿，刷新不会丢失',
                  '目前瀏覽器儲存了本機草稿，重新整理不會遺失',
                  'Unpublished local draft saved in this browser'
                )}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (
                    !confirm(
                      tr(
                        lang,
                        '确认丢弃本地未发布草稿并恢复到远端数据吗？',
                        '確認捨棄本機未發布草稿並恢復到遠端資料嗎？',
                        'Discard local unpublished draft and reload remote data?'
                      )
                    )
                  )
                    return;
                  clearAdminDraft();
                  onDiscardDraft();
                }}
                className="kh-btn kh-btn-danger kh-btn-sm"
              >
                <RotateCcw size={13} />
                <span>{t('discardDraft')}</span>
              </button>
            </div>
          )}
        </section>

        <section className="kh-card p-5">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">{t('backupTitle')}</h3>
          <div className="mt-3 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => exportV2JsonBackup(data)}
              className="kh-btn kh-btn-ghost kh-btn-sm"
            >
              <Download size={14} />
              <span>{t('exportV2Json')}</span>
            </button>
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="kh-btn kh-btn-ghost kh-btn-sm"
            >
              <Upload size={14} />
              <span>{t('importJson')}</span>
            </button>
            <button
              type="button"
              onClick={() => excelInputRef.current?.click()}
              className="kh-btn kh-btn-ghost kh-btn-sm"
            >
              <FileSpreadsheet size={14} />
              <span>{t('importExcel')}</span>
            </button>
          </div>
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleImportJson}
          />
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={handleImportExcel}
          />
        </section>
      </div>

      {/* 口令设置弹窗 */}
      {enrollTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setEnrollTarget(null)}
        >
          <div className="kh-card w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {t('setVaultPassword')} · {enrollTarget.label}
              </h3>
              <button
                type="button"
                onClick={() => setEnrollTarget(null)}
                className="bg-transparent border-0 text-[var(--text-secondary)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <p className="mb-4 text-xs leading-relaxed text-[var(--text-secondary)]">
              {tr(
                lang,
                '浏览器将用 PBKDF2（21 万次迭代）把该口令派生为 KEK 并包裹该用户的 256-bit DEK，口令本身不会被明文保存。',
                '瀏覽器將用 PBKDF2（21 萬次疊代）把該口令派生為 KEK 並包裹該使用者的 256-bit DEK，口令本身不會被明文儲存。',
                'The browser derives a KEK via PBKDF2 (210,000 iterations) to wrap this user’s 256-bit DEK. The password itself is never stored.'
              )}
            </p>
            <form onSubmit={handleEnrollSubmit} className="flex flex-col gap-3">
              <input
                type="password"
                className="kh-input"
                placeholder={tr(
                  lang,
                  '输入新口令（建议 8 位以上字母数字组合）',
                  '輸入新口令（建議 8 位以上字母數字組合）',
                  'Enter new password (8+ alphanumeric chars recommended)'
                )}
                minLength={6}
                value={enrollPassword}
                onChange={(e) => setEnrollPassword(e.target.value)}
                required
                autoFocus
              />
              <div className="flex justify-end gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => setEnrollTarget(null)}
                  className="kh-btn kh-btn-ghost"
                >
                  {t('cancel')}
                </button>
                <button type="submit" disabled={enrolling} className="kh-btn kh-btn-primary">
                  {enrolling ? t('loading') : t('confirm')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
    </div>
  );
}
