import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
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
import { exportVaultReleaseZip } from '../../core/vault';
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
import type { I18nKey } from '../../i18n/dict';

interface AdminVaultPublisherProps {
  data: PlatformDataV2;
  onUpdateData: (updater: (prev: PlatformDataV2) => PlatformDataV2, message?: string) => void;
  hasUnsavedDraft: boolean;
  onDiscardDraft: () => void;
  t: (key: I18nKey) => string;
}

export function AdminVaultPublisher({
  data,
  onUpdateData,
  hasUnsavedDraft,
  onDiscardDraft,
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
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const excelInputRef = useRef<HTMLInputElement | null>(null);

  const realInvestors = useMemo(() => data.investors.filter((i) => !i.demo), [data.investors]);
  const reconciliation = useMemo(() => computeReconciliationReport(data), [data]);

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
              a.id === enrollTarget.id ? { ...a, vault, legacyPasswordHash: legacyHash } : a
            ),
          }),
          `已为管理员 ${enrollTarget.label} 生成独立 AES-GCM 密钥信封`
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
              i.id === enrollTarget.id ? { ...i, vault, legacyPasswordHash: legacyHash } : i
            ),
          }),
          `已为投资人 ${enrollTarget.label} 生成独立 AES-GCM 密钥信封`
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
      alert('请先至少为管理员账号设置加密口令，再生成加密发布包。');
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
        `加密发布包已生成（已加密 ${bundle.enrolledCount} 个账号${
          bundle.pendingCount > 0 ? `，另有 ${bundle.pendingCount} 个账号待设置口令` : ''
        }）`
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
      onUpdateData(() => upgraded, '已导入并自动转换为 v2 账务数据结构');
      setSnapshotInput(upgraded.snapshotDate);
    } catch (err) {
      alert(`JSON 导入失败：${err instanceof Error ? err.message : String(err)}`);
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
              title: 'Excel 批量导入',
              detail: '账户通过 Excel 导入并已完成独立密钥初始化。',
            },
          ],
        });
      }
      onUpdateData(
        (prev) => ({ ...prev, investors: [...created, ...prev.investors] }),
        `已从 Excel 导入 ${created.length} 位投资者`
      );
    } catch (err) {
      alert(`Excel 导入失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[1.35rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-tight">
            {t('navAdminVault')}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-tertiary)]">
            纯静态分人加密发布台 · 已入库 {enrolledAccounts} / {totalAccounts} 个账号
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
                <th>角色</th>
                <th>账号 / 姓名</th>
                <th>{t('status')}</th>
                <th>加密分片 ID</th>
                <th className="text-right">{t('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {data.adminUsers.map((adm) => (
                <tr key={adm.id}>
                  <td>
                    <span className="rounded bg-[var(--warn-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--warn)]">
                      管理员
                    </span>
                  </td>
                  <td className="font-semibold">
                    {adm.name} <span className="num text-xs text-[var(--text-tertiary)]">({adm.username})</span>
                  </td>
                  <td>
                    {adm.vault ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--up)]">
                        <ShieldCheck size={14} /> {t('enrolled')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--warn)]">
                        <ShieldAlert size={14} /> {t('notEnrolled')}
                      </span>
                    )}
                  </td>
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
                      投资人
                    </span>
                  </td>
                  <td className="font-semibold">
                    {inv.name} <span className="num text-xs text-[var(--text-tertiary)]">#{inv.id}</span>
                  </td>
                  <td>
                    {inv.vault ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--up)]">
                        <ShieldCheck size={14} /> {t('enrolled')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--warn)]">
                        <ShieldAlert size={14} /> {t('notEnrolled')}
                      </span>
                    )}
                  </td>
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
          <strong>发布步骤：</strong>
          1. 为上方所有账号点一次「设置 / 重设口令」生成独立 DEK 信封（之后日常改估值或录流水无需再输入投资人密码）。
          2. 点击右上角「生成并下载加密发布包 (.zip)」，解压覆盖到仓库 <code className="num">data/</code> 目录（生成 <code className="num">data/vault/manifest.json</code> 与各分片密文及 <code className="num">data/demo.json</code>）。
          3. 删除仓库中的旧版明文 <code className="num">data/latest.json</code> 后执行 <code className="num">git push</code>，站点即切换为零明文分人加密模式。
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
                <th>投资人</th>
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
                    {row.investorName}{' '}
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
                  `已更新数据基准日为 ${snapshotInput}`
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
                当前浏览器保存了本地草稿，刷新不会丢失
              </span>
              <button
                type="button"
                onClick={() => {
                  if (!confirm('确认丢弃本地未发布草稿并恢复到远端数据吗？')) return;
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
              浏览器将用 PBKDF2（21 万次迭代）把该口令派生为 KEK 并包裹该用户的 256-bit DEK，口令本身不会被明文保存。
            </p>
            <form onSubmit={handleEnrollSubmit} className="flex flex-col gap-3">
              <input
                type="password"
                className="kh-input"
                placeholder="输入新口令（建议 8 位以上字母数字组合）"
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
    </div>
  );
}
