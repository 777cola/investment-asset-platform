import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Eye,
  FileText,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
  ShieldCheck,
  ShieldAlert,
} from 'lucide-react';
import { DailyReportPushCard } from '../../components/DailyReportPushCard';
import { ReportPreviewModal } from '../../components/ReportPreviewModal';
import { buildInvestorSlice } from '../../core/vault';
import {
  computeInvestorAnalytics,
  computeProductAnalytics,
  fmtCurrency,
  fmtCurrencyCompact,
  fmtCurrencyExact,
  fmtNav,
  fmtShares,
  fmtSignedPct,
  getProductNavAtDate,
  todayIso,
  visibleRealProducts,
} from '../../core/finance';
import { createOrRewrapVaultEnrollment, sha256Hex } from '../../core/crypto';
import { generateNextInvestorId, generateUniqueId } from '../../core/storage';
import {
  resolveInvestorRole,
  type InvestorRole,
  type InvestorV2,
  type PlatformDataV2,
} from '../../core/schema';
import type { I18nKey, Lang } from '../../i18n/dict';
import {
  localizeInvestorName,
  localizePlatformName,
  localizeProductName,
  tr,
} from '../../i18n/localize';

interface AdminInvestorsProps {
  data: PlatformDataV2;
  onUpdateData: (updater: (prev: PlatformDataV2) => PlatformDataV2, message?: string) => void;
  onPreviewInvestor: (investorId: string) => void;
  lang: Lang;
  t: (key: I18nKey, params?: Record<string, string | number>) => string;
}

export function AdminInvestors({
  data,
  onUpdateData,
  onPreviewInvestor,
  lang,
  t,
}: AdminInvestorsProps) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(data.investors[0]?.id || '');
  const [modalMode, setModalMode] = useState<'add' | 'edit' | null>(null);
  const [previewDailyOpen, setPreviewDailyOpen] = useState(false);

  const reportSubs = data.settings.reportSubscriptions ?? {
    dailyInvestorIds: ['007', '001', '002'],
    includeFridayWeekly: true,
    sendTime: '19:00',
    language: 'zh' as const,
  };

  const toggleInvestorDailyPush = (inv: InvestorV2) => {
    const realIds = data.investors.filter((i) => !i.demo).map((i) => i.id);
    const set = new Set(reportSubs.dailyInvestorIds);
    const willEnable = !set.has(inv.id);
    if (willEnable) set.add(inv.id);
    else set.delete(inv.id);
    const nextIds = realIds.filter((id) => set.has(id));
    const label = localizeInvestorName(inv.name, lang);
    onUpdateData(
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          reportSubscriptions: {
            ...reportSubs,
            dailyInvestorIds: nextIds,
          },
        },
      }),
      willEnable
        ? tr(lang, `已为 ${label} 开启每日微信日报推送`, `已為 ${label} 開啟每日微信日報推送`, `Enabled daily WeChat report for ${label}`)
        : tr(lang, `已为 ${label} 关闭每日微信日报推送`, `已為 ${label} 關閉每日微信日報推送`, `Disabled daily WeChat report for ${label}`)
    );
  };

  // 编辑弹窗表单状态
  const [formName, setFormName] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formAliases, setFormAliases] = useState('');
  const [formJoinedAt, setFormJoinedAt] = useState(todayIso());
  const [formRole, setFormRole] = useState<InvestorRole>('self');
  const [formPrincipalProtected, setFormPrincipalProtected] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // 出入金内联表单
  const [ffType, setFfType] = useState<'deposit' | 'withdrawal'>('deposit');
  const [ffDate, setFfDate] = useState(todayIso());
  const [ffAmount, setFfAmount] = useState('');
  const [ffNote, setFfNote] = useState('');

  // 份额申赎内联表单
  const realProducts = useMemo(() => visibleRealProducts(data.products), [data.products]);
  const [lotProductId, setLotProductId] = useState<string>(realProducts[0]?.id || '');
  const [lotType, setLotType] = useState<'subscribe' | 'redeem'>('subscribe');
  const [lotDate, setLotDate] = useState(todayIso());
  const [lotAmount, setLotAmount] = useState('');
  const [lotNavOverride, setLotNavOverride] = useState('');
  const [lotNote, setLotNote] = useState('');

  // 固定利率
  const [rateInput, setRateInput] = useState('');

  // 沟通纪要
  const [noticeDate, setNoticeDate] = useState(todayIso());
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeDetail, setNoticeDetail] = useState('');

  const filteredInvestors = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.investors;
    return data.investors.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.id.toLowerCase().includes(q) ||
        i.usernames.some((u) => u.toLowerCase().includes(q))
    );
  }, [data.investors, search]);

  const selectedInvestor =
    data.investors.find((i) => i.id === selectedId) || filteredInvestors[0] || null;

  const productAnalyticsMap = useMemo(() => {
    const m = new Map<string, ReturnType<typeof computeProductAnalytics>>();
    for (const p of data.products) {
      m.set(p.id, computeProductAnalytics(p, data.profitRecords));
    }
    return m;
  }, [data.products, data.profitRecords]);

  const selectedAnalytics = useMemo(() => {
    if (!selectedInvestor) return null;
    return computeInvestorAnalytics(
      selectedInvestor,
      data.products,
      data.interestRecords,
      data.profitRecords,
      selectedInvestor.demo ? selectedInvestor.lastReview || data.snapshotDate : data.snapshotDate
    );
  }, [selectedInvestor, data.products, data.interestRecords, data.profitRecords, data.snapshotDate]);

  const autoNavForLot = useMemo(() => {
    const pa = productAnalyticsMap.get(lotProductId);
    return getProductNavAtDate(pa, lotDate);
  }, [productAnalyticsMap, lotProductId, lotDate]);

  const effectiveLotNav = useMemo(() => {
    const parsed = parseFloat(lotNavOverride);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : autoNavForLot;
  }, [lotNavOverride, autoNavForLot]);

  const impliedLotShares = useMemo(() => {
    const amt = parseFloat(lotAmount);
    if (!Number.isFinite(amt) || amt <= 0 || effectiveLotNav <= 0) return 0;
    return amt / effectiveLotNav;
  }, [lotAmount, effectiveLotNav]);

  const openAddModal = () => {
    setFormName('');
    setFormPassword('');
    setFormAliases('');
    setFormJoinedAt(todayIso());
    setFormRole('fixed_protected');
    setFormPrincipalProtected(true);
    setModalMode('add');
  };

  const openEditModal = (inv: InvestorV2) => {
    const resolvedRole = resolveInvestorRole(inv);
    setFormName(inv.name);
    setFormPassword('');
    setFormAliases(inv.usernames.join(', '));
    setFormJoinedAt(inv.joinedAt || todayIso());
    setFormRole(resolvedRole);
    setFormPrincipalProtected(
      inv.principalProtected ?? (resolvedRole === 'fixed_protected' && !inv.demo)
    );
    setModalMode('edit');
  };

  const roleBadgeMeta = (inv: InvestorV2) => {
    const role = resolveInvestorRole(inv);
    if (role === 'demo') return { label: t('demoBadge'), color: 'var(--text-tertiary)' };
    if (role === 'fixed_protected') {
      return { label: t('investorRoleProtected'), color: 'var(--up)' };
    }
    if (role === 'aggregate') {
      return { label: t('investorRoleAggregate'), color: 'var(--orange-500)' };
    }
    return { label: t('investorRoleSelf'), color: 'var(--brand)' };
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = formName.trim();
    if (!name) return;
    if (modalMode === 'add' && formPassword.trim().length < 6) {
      alert(tr(lang, '新增投资者请至少设置 6 位密码', '新增投資者請至少設定 6 位密碼', 'Password must be at least 6 characters for new investors.'));
      return;
    }

    setSavingProfile(true);
    try {
      const aliases = formAliases
        .split(/[,，\s]+/)
        .map((s) => s.trim())
        .filter((s) => s && s !== name);

      const pwd = formPassword.trim();

      if (modalMode === 'add') {
        const newId = generateNextInvestorId(data.investors.map((i) => i.id));
        const slotId = `inv-${newId}-${Math.random().toString(16).slice(2, 8)}`;
        const vault = await createOrRewrapVaultEnrollment(slotId, pwd);
        const legacyHash = await sha256Hex(pwd);
        const newInv: InvestorV2 = {
          id: newId,
          name,
          usernames: aliases,
          legacyPasswordHash: legacyHash,
          vault,
          joinedAt: formJoinedAt,
          lastReview: todayIso(),
          fixedRate: null,
          rateUpdatedAt: null,
          investorRole: formRole,
          principalProtected: formPrincipalProtected,
          demo: false,
          fundFlow: [],
          positionLots: [],
          notices: [
            {
              id: generateUniqueId('NTC'),
              date: todayIso(),
              title: tr(lang, '账户建立', '帳戶建立', 'Account Created'),
              detail: tr(
                lang,
                '账户已录入平台并启用独立加密分片。',
                '帳戶已錄入平台並啟用獨立加密分片。',
                'Account created with an isolated encrypted vault slice.'
              ),
            },
          ],
        };
        onUpdateData(
          (prev) => ({ ...prev, investors: [newInv, ...prev.investors] }),
          tr(lang, `已新增投资者 ${name} (#${newId})`, `已新增投資者 ${name} (#${newId})`, `Added investor ${name} (#${newId})`)
        );
        setSelectedId(newId);
      } else if (modalMode === 'edit' && selectedInvestor) {
        let nextVault = selectedInvestor.vault;
        let nextLegacyHash = selectedInvestor.legacyPasswordHash;
        if (pwd) {
          const slotId =
            selectedInvestor.vault?.slotId ||
            `inv-${selectedInvestor.id}-${Math.random().toString(16).slice(2, 8)}`;
          nextVault = await createOrRewrapVaultEnrollment(
            slotId,
            pwd,
            selectedInvestor.vault?.dekB64
          );
          nextLegacyHash = '';
        }
        const nextRole: InvestorRole = selectedInvestor.demo ? 'demo' : formRole;
        const nextProtected = selectedInvestor.demo ? false : formPrincipalProtected;
        onUpdateData(
          (prev) => ({
            ...prev,
            investors: prev.investors.map((inv) =>
              inv.id === selectedInvestor.id
                ? {
                    ...inv,
                    name,
                    usernames: aliases,
                    joinedAt: formJoinedAt,
                    lastReview: todayIso(),
                    investorRole: nextRole,
                    principalProtected: nextProtected,
                    vault: nextVault,
                    legacyPasswordHash: nextLegacyHash,
                  }
                : inv
            ),
          }),
          tr(lang, `已更新投资者 ${name}`, `已更新投資者 ${name}`, `Updated investor ${name}`)
        );
      }
      setModalMode(null);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDeleteInvestor = (inv: InvestorV2) => {
    if (
      !confirm(
        tr(
          lang,
          `确定删除投资者 ${inv.name} (#${inv.id}) 吗？`,
          `確定刪除投資者 ${inv.name} (#${inv.id}) 嗎？`,
          `Delete investor ${inv.name} (#${inv.id})?`
        )
      )
    )
      return;
    onUpdateData(
      (prev) => ({
        ...prev,
        investors: prev.investors.filter((i) => i.id !== inv.id),
      }),
      tr(lang, `已删除投资者 ${inv.name}`, `已刪除投資者 ${inv.name}`, `Deleted investor ${inv.name}`)
    );
  };

  const handleAddFundFlow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvestor) return;
    const amt = parseFloat(ffAmount);
    if (!ffDate || !Number.isFinite(amt) || amt <= 0) return;
    onUpdateData(
      (prev) => ({
        ...prev,
        investors: prev.investors.map((inv) =>
          inv.id === selectedInvestor.id
            ? {
                ...inv,
                fundFlow: [
                  ...inv.fundFlow,
                  {
                    id: generateUniqueId('FF'),
                    date: ffDate,
                    type: ffType,
                    amount: amt,
                    note: ffNote.trim(),
                  },
                ],
              }
            : inv
        ),
      }),
      tr(lang, '已添加出入金记录', '已新增出入金紀錄', 'Cash flow recorded')
    );
    setFfAmount('');
    setFfNote('');
  };

  const handleDeleteFundFlow = (flowId: string) => {
    if (
      !selectedInvestor ||
      !confirm(tr(lang, '确认删除该笔出入金记录？', '確認刪除該筆出入金紀錄？', 'Delete this cash flow entry?'))
    )
      return;
    onUpdateData(
      (prev) => ({
        ...prev,
        investors: prev.investors.map((inv) =>
          inv.id === selectedInvestor.id
            ? { ...inv, fundFlow: inv.fundFlow.filter((f) => f.id !== flowId) }
            : inv
        ),
      }),
      tr(lang, '已删除出入金记录', '已刪除出入金紀錄', 'Cash flow deleted')
    );
  };

  const handleAddShareLot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvestor || !lotProductId) return;
    const amt = parseFloat(lotAmount);
    if (!lotDate || !Number.isFinite(amt) || amt <= 0 || effectiveLotNav <= 0) return;
    const shares = amt / effectiveLotNav;
    onUpdateData(
      (prev) => ({
        ...prev,
        investors: prev.investors.map((inv) =>
          inv.id === selectedInvestor.id
            ? {
                ...inv,
                positionLots: [
                  ...inv.positionLots,
                  {
                    id: generateUniqueId('LOT'),
                    productId: lotProductId,
                    date: lotDate,
                    type: lotType,
                    amount: amt,
                    unitNav: effectiveLotNav,
                    shares,
                    note: lotNote.trim(),
                  },
                ],
              }
            : inv
        ),
      }),
      tr(
        lang,
        `已录入份额${lotType === 'subscribe' ? '申购' : '赎回'} (${fmtShares(shares)} 份)`,
        `已錄入份額${lotType === 'subscribe' ? '申購' : '贖回'} (${fmtShares(shares)} 份)`,
        `Recorded ${lotType === 'subscribe' ? 'subscription' : 'redemption'} (${fmtShares(shares)} shares)`
      )
    );
    setLotAmount('');
    setLotNavOverride('');
    setLotNote('');
  };

  const handleDeleteLot = (lotId: string) => {
    if (
      !selectedInvestor ||
      !confirm(tr(lang, '确认删除该笔份额流水？', '確認刪除該筆份額流水？', 'Delete this share lot?'))
    )
      return;
    onUpdateData(
      (prev) => ({
        ...prev,
        investors: prev.investors.map((inv) =>
          inv.id === selectedInvestor.id
            ? { ...inv, positionLots: inv.positionLots.filter((l) => l.id !== lotId) }
            : inv
        ),
      }),
      tr(lang, '已删除份额记录', '已刪除份額紀錄', 'Share lot deleted')
    );
  };

  const handleSaveFixedRate = () => {
    if (!selectedInvestor) return;
    const val = rateInput.trim();
    const rate = val === '' ? null : parseFloat(val) / 100;
    if (rate !== null && (!Number.isFinite(rate) || rate < 0 || rate > 1)) return;
    onUpdateData(
      (prev) => ({
        ...prev,
        investors: prev.investors.map((inv) =>
          inv.id === selectedInvestor.id
            ? { ...inv, fixedRate: rate, rateUpdatedAt: todayIso() }
            : inv
        ),
      }),
      tr(lang, '已更新固定年利率', '已更新固定年利率', 'Fixed annual rate updated')
    );
  };

  const handleAddNotice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvestor || !noticeTitle.trim()) return;
    onUpdateData(
      (prev) => ({
        ...prev,
        investors: prev.investors.map((inv) =>
          inv.id === selectedInvestor.id
            ? {
                ...inv,
                notices: [
                  {
                    id: generateUniqueId('NTC'),
                    date: noticeDate,
                    title: noticeTitle.trim(),
                    detail: noticeDetail.trim(),
                  },
                  ...inv.notices,
                ],
              }
            : inv
        ),
      }),
      tr(lang, '已添加沟通纪要', '已新增溝通紀要', 'Notice added')
    );
    setNoticeTitle('');
    setNoticeDetail('');
  };

  const handleDeleteNotice = (noticeId: string) => {
    if (!selectedInvestor) return;
    onUpdateData(
      (prev) => ({
        ...prev,
        investors: prev.investors.map((inv) =>
          inv.id === selectedInvestor.id
            ? { ...inv, notices: inv.notices.filter((n) => n.id !== noticeId) }
            : inv
        ),
      }),
      tr(lang, '已删除沟通纪要', '已刪除溝通紀要', 'Notice deleted')
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[1.35rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-tight">
            {t('navAdminInvestors')}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-tertiary)]">
            {data.investors.length} {t('investorListTitle')}
          </p>
        </div>
        <button type="button" onClick={openAddModal} className="kh-btn kh-btn-primary">
          <Plus size={15} />
          <span>{t('addInvestor')}</span>
        </button>
      </div>

      {/* 每日投资日报微信推送名单设置模块 */}
      <DailyReportPushCard
        data={data}
        onUpdateData={onUpdateData}
        lang={lang}
        t={t}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[268px_minmax(0,1fr)] items-start">
        {/* 左侧投资者列表 */}
        <section className="kh-card p-3.5">
          <div className="relative mb-3">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="text"
              className="kh-input h-9 text-xs"
              style={{ paddingLeft: '32px' }}
              placeholder={t('search')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1 max-h-[600px] overflow-y-auto">
            {filteredInvestors.map((inv) => {
              const active = selectedInvestor?.id === inv.id;
              return (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(inv.id);
                    setRateInput(
                      inv.fixedRate != null ? (inv.fixedRate * 100).toFixed(2) : ''
                    );
                  }}
                  className="kh-squircle flex items-center justify-between gap-2 rounded-[9px] border px-3 py-2.5 text-left transition-colors cursor-pointer"
                  style={{
                    background: active ? 'var(--brand-soft)' : 'transparent',
                    borderColor: active ? 'var(--brand-border)' : 'transparent',
                  }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="truncate text-[0.84rem] font-bold"
                        style={{ color: active ? 'var(--brand)' : 'var(--text-primary)' }}
                      >
                        {localizeInvestorName(inv.name, lang)}
                      </span>
                      {inv.demo && (
                        <span className="rounded-[5px] bg-[var(--surface-3)] px-1.5 py-0.5 text-[0.64rem] font-semibold text-[var(--text-tertiary)]">
                          Demo
                        </span>
                      )}
                      {!inv.demo && inv.fixedRate != null && (
                        <span className="num text-[0.68rem] font-semibold text-[var(--up)]">
                          {(inv.fixedRate * 100).toFixed(0)}%
                        </span>
                      )}
                      {!inv.demo && reportSubs.dailyInvestorIds.includes(inv.id) && (
                        <span
                          className="rounded-[5px] bg-[var(--brand-soft)] px-1.5 py-0.5 text-[0.62rem] font-semibold text-[var(--brand)] shrink-0"
                          title={tr(lang, '已开启每日微信日报推送', '已開啟每日微信日報推送', 'Daily WeChat report enabled')}
                        >
                          {tr(lang, '日报', '日報', 'Daily')}
                        </span>
                      )}
                    </div>
                    <div className="num text-[0.7rem] text-[var(--text-tertiary)]">#{inv.id}</div>
                  </div>
                  {!inv.demo && (
                    <span
                      title={
                        !inv.vault
                          ? t('notEnrolled')
                          : inv.vault.kdfInput === 'sha256-hex'
                            ? t('enrolledLegacyHash')
                            : t('enrolled')
                      }
                      style={{
                        color:
                          inv.vault && inv.vault.kdfInput !== 'sha256-hex'
                            ? 'var(--up)'
                            : 'var(--warn)',
                      }}
                    >
                      {inv.vault && inv.vault.kdfInput !== 'sha256-hex' ? (
                        <ShieldCheck size={14} />
                      ) : (
                        <ShieldAlert size={14} />
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* 右侧选中投资者详情 */}
        {selectedInvestor && selectedAnalytics ? (
          <div className="flex flex-col gap-5 min-w-0">
            {/* 头部操作栏 + 细线分割 KPI */}
            <section className="kh-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">
                      {localizeInvestorName(selectedInvestor.name, lang)}
                    </h2>
                    <span className="num text-xs text-[var(--text-tertiary)]">
                      #{selectedInvestor.id}
                    </span>
                    {(() => {
                      const rb = roleBadgeMeta(selectedInvestor);
                      return (
                        <span className="kh-status-dot" style={{ color: rb.color }}>
                          {rb.label}
                        </span>
                      );
                    })()}
                  </div>
                  {selectedInvestor.usernames.length > 0 && (
                    <div className="mt-1 text-xs text-[var(--text-tertiary)]">
                      {tr(lang, '别名', '別名', 'Aliases')}: {selectedInvestor.usernames.join(' / ')}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!selectedInvestor.demo && (() => {
                    const pushed = reportSubs.dailyInvestorIds.includes(selectedInvestor.id);
                    return (
                      <button
                        type="button"
                        onClick={() => toggleInvestorDailyPush(selectedInvestor)}
                        className={`kh-btn kh-btn-sm ${pushed ? 'kh-btn-subtle' : 'kh-btn-ghost'}`}
                        style={
                          pushed
                            ? {
                                background: 'var(--up-bg)',
                                borderColor: 'var(--up-border)',
                                color: 'var(--up)',
                              }
                            : undefined
                        }
                      >
                        {pushed ? <Bell size={13} /> : <BellOff size={13} />}
                        <span>
                          {pushed
                            ? tr(lang, '微信日报：已开启', '微信日報：已開啟', 'WeChat Daily: ON')
                            : tr(lang, '微信日报：未开启', '微信日報：未開啟', 'WeChat Daily: OFF')}
                        </span>
                      </button>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => setPreviewDailyOpen(true)}
                    className="kh-btn kh-btn-ghost kh-btn-sm"
                  >
                    <FileText size={13} />
                    <span>{tr(lang, '预览日报', '預覽日報', 'Daily PDF')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onPreviewInvestor(selectedInvestor.id)}
                    className="kh-btn kh-btn-primary kh-btn-sm"
                  >
                    <Eye size={13} />
                    <span>{t('viewAsInvestor')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedInvestor)}
                    className="kh-btn kh-btn-ghost kh-btn-sm"
                  >
                    <Pencil size={13} />
                    <span>{t('editInvestor')}</span>
                  </button>
                  {!selectedInvestor.demo && (
                    <button
                      type="button"
                      onClick={() => handleDeleteInvestor(selectedInvestor)}
                      className="kh-btn kh-btn-danger kh-btn-sm"
                    >
                      <Trash2 size={13} />
                      <span>{t('delete')}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 divide-x divide-y divide-[var(--border-subtle)] border-t border-[var(--border)] bg-[var(--surface-2)] lg:grid-cols-4 lg:divide-y-0">
                <div className="p-4">
                  <div className="kh-label">{t('totalInvested')}</div>
                  <div className="num mt-1.5 text-lg font-extrabold text-[var(--text-primary)]">
                    {fmtCurrencyCompact(selectedAnalytics.netInvested, lang)}
                  </div>
                </div>
                <div className="p-4">
                  <div className="kh-label">{t('latestValuation')}</div>
                  <div className="num mt-1.5 text-lg font-extrabold text-[var(--text-primary)]">
                    {fmtCurrencyCompact(selectedAnalytics.totalMarketValue, lang)}
                  </div>
                </div>
                <div className="p-4">
                  <div className="kh-label">{t('returnRate')}</div>
                  <div
                    className="num mt-1.5 text-lg font-extrabold"
                    style={{
                      color: selectedAnalytics.returnRate >= 0 ? 'var(--up)' : 'var(--down)',
                    }}
                  >
                    {fmtSignedPct(selectedAnalytics.returnRate)}
                  </div>
                </div>
                <div className="p-4">
                  <div className="kh-label">{t('unallocatedCash')}</div>
                  <div className="num mt-1.5 text-lg font-extrabold text-[var(--text-primary)]">
                    {fmtCurrencyCompact(selectedAnalytics.unallocatedCash, lang)}
                  </div>
                </div>
              </div>
            </section>

            {/* 份额申购与赎回（升级后的核心份额台账） */}
            <section className="kh-card p-5">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                {t('positionsTableTitle')} & {t('addShareTrade')}
              </h3>

              <form
                onSubmit={handleAddShareLot}
                className="kh-subcard mt-3 grid grid-cols-1 gap-2.5 p-3.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 items-end"
              >
                <div>
                  <label className="mb-1 block text-[0.7rem] text-[var(--text-tertiary)]">
                    {t('productName')}
                  </label>
                  <select
                    className="kh-input h-9 text-xs"
                    value={lotProductId}
                    onChange={(e) => {
                      setLotProductId(e.target.value);
                      setLotNavOverride('');
                    }}
                  >
                    {realProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {localizeProductName(p.name, lang)} ({localizePlatformName(p.platform, lang)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[0.7rem] text-[var(--text-tertiary)]">
                    {t('type')}
                  </label>
                  <select
                    className="kh-input h-9 text-xs"
                    value={lotType}
                    onChange={(e) => setLotType(e.target.value as 'subscribe' | 'redeem')}
                  >
                    <option value="subscribe">{t('subscribe')}</option>
                    <option value="redeem">{t('redeem')}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[0.7rem] text-[var(--text-tertiary)]">
                    {t('date')}
                  </label>
                  <input
                    type="date"
                    className="kh-input h-9 text-xs num"
                    value={lotDate}
                    onChange={(e) => setLotDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[0.7rem] text-[var(--text-tertiary)]">
                    {t('amount')} (¥)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    className="kh-input h-9 text-xs num"
                    placeholder="100000"
                    value={lotAmount}
                    onChange={(e) => setLotAmount(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[0.7rem] text-[var(--text-tertiary)]">
                    {t('tradeNav')} ({tr(lang, '自动', '自動', 'Auto')} {fmtNav(autoNavForLot)})
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    className="kh-input h-9 text-xs num"
                    placeholder={fmtNav(autoNavForLot)}
                    value={lotNavOverride}
                    onChange={(e) => setLotNavOverride(e.target.value)}
                  />
                </div>
                <button type="submit" className="kh-btn kh-btn-primary h-9 text-xs">
                  <Plus size={14} />
                  <span>
                    {impliedLotShares > 0
                      ? `${fmtShares(impliedLotShares)} ${tr(lang, '份', '份', 'sh')}`
                      : t('add')}
                  </span>
                </button>
              </form>

              {/* 当前持仓汇总 */}
              <div className="mt-3 overflow-x-auto">
                <table className="kh-table">
                  <thead>
                    <tr>
                      <th>{t('productName')}</th>
                      <th className="text-right">{t('shares')}</th>
                      <th className="text-right">{t('avgCostNav')}</th>
                      <th className="text-right">{t('latestUnitNav')}</th>
                      <th className="text-right">{t('marketValue')}</th>
                      <th className="text-right">{t('returnRate')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedAnalytics.positions.map((pos) => (
                      <tr key={pos.productId} style={{ opacity: pos.isClosed ? 0.72 : 1 }}>
                        <td className="font-semibold">
                          <div className="flex items-center gap-2">
                            <span>{localizeProductName(pos.productName, lang)}</span>
                            {pos.status === 'closed' && (
                              <span className="kh-status-dot text-[var(--down)]">
                                {t('statusClosed')}
                              </span>
                            )}
                            {pos.status === 'winding_down' && (
                              <span className="kh-status-dot text-[var(--warn)]">
                                {t('statusWindingDown')}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="num text-right">{fmtShares(pos.shares)}</td>
                        <td className="num text-right">{fmtNav(pos.avgCostNav)}</td>
                        <td className="num text-right">{fmtNav(pos.latestUnitNav)}</td>
                        <td className="num text-right font-semibold">
                          {fmtCurrency(pos.marketValue)}
                        </td>
                        <td
                          className="num text-right font-semibold"
                          style={{ color: pos.returnRate >= 0 ? 'var(--up)' : 'var(--down)' }}
                        >
                          {fmtSignedPct(pos.returnRate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* 份额流水 */}
              {selectedInvestor.positionLots.length > 0 && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-xs font-semibold text-[var(--text-secondary)]">
                    {t('lotHistoryTitle')} ({selectedInvestor.positionLots.length})
                  </summary>
                  <div className="mt-2 max-h-[200px] overflow-auto">
                    <table className="kh-table">
                      <thead>
                        <tr>
                          <th>{t('date')}</th>
                          <th>{t('productName')}</th>
                          <th>{t('type')}</th>
                          <th className="text-right">{t('amount')}</th>
                          <th className="text-right">{t('tradeNav')}</th>
                          <th className="text-right">{t('tradeShares')}</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {[...selectedInvestor.positionLots]
                          .sort((a, b) => b.date.localeCompare(a.date))
                          .map((lot) => (
                            <tr key={lot.id}>
                              <td className="num text-xs">{lot.date}</td>
                              <td className="text-xs">
                                {(() => {
                                  const pr = data.products.find((p) => p.id === lot.productId);
                                  return pr ? localizeProductName(pr.name, lang) : lot.productId;
                                })()}
                              </td>
                              <td className="text-xs">
                                {lot.type === 'subscribe' ? t('subscribe') : t('redeem')}
                              </td>
                              <td className="num text-right text-xs">{fmtCurrency(lot.amount)}</td>
                              <td className="num text-right text-xs">{fmtNav(lot.unitNav)}</td>
                              <td className="num text-right text-xs">{fmtShares(lot.shares)}</td>
                              <td className="text-right">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLot(lot.id)}
                                  className="text-xs text-[var(--down)] bg-transparent border-0 cursor-pointer"
                                >
                                  {t('delete')}
                                </button>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              )}
            </section>

            {/* 资金出入金流水 */}
            <section className="kh-card p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  {t('fundFlowTitle')}
                </h3>
                <div className="flex gap-3 text-xs num">
                  <span className="text-[var(--up)]">
                    +{fmtCurrencyCompact(selectedAnalytics.totalDeposits, lang)}
                  </span>
                  <span className="text-[var(--down)]">
                    -{fmtCurrencyCompact(selectedAnalytics.totalWithdrawals, lang)}
                  </span>
                </div>
              </div>

              <form
                onSubmit={handleAddFundFlow}
                className="kh-subcard mb-3 grid grid-cols-1 gap-2 p-3 sm:grid-cols-2 lg:grid-cols-5"
              >
                <select
                  className="kh-input h-9 text-xs"
                  value={ffType}
                  onChange={(e) => setFfType(e.target.value as 'deposit' | 'withdrawal')}
                >
                  <option value="deposit">{t('deposit')}</option>
                  <option value="withdrawal">{t('withdrawal')}</option>
                </select>
                <input
                  type="date"
                  className="kh-input h-9 text-xs num"
                  value={ffDate}
                  onChange={(e) => setFfDate(e.target.value)}
                  required
                />
                <input
                  type="number"
                  step="0.01"
                  className="kh-input h-9 text-xs num"
                  placeholder={t('amount')}
                  value={ffAmount}
                  onChange={(e) => setFfAmount(e.target.value)}
                  required
                />
                <input
                  type="text"
                  className="kh-input h-9 text-xs"
                  placeholder={t('note')}
                  value={ffNote}
                  onChange={(e) => setFfNote(e.target.value)}
                />
                <button type="submit" className="kh-btn kh-btn-primary h-9 text-xs">
                  {t('addFundFlow')}
                </button>
              </form>

              <div className="max-h-[220px] overflow-auto">
                <table className="kh-table">
                  <thead>
                    <tr>
                      <th>{t('date')}</th>
                      <th>{t('type')}</th>
                      <th className="text-right">{t('amount')}</th>
                      <th>{t('note')}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {[...selectedInvestor.fundFlow]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((f) => (
                        <tr key={f.id}>
                          <td className="num text-xs">{f.date}</td>
                          <td className="text-xs">
                            {f.type === 'deposit' ? t('deposit') : t('withdrawal')}
                          </td>
                          <td
                            className="num text-right text-xs font-semibold"
                            style={{ color: f.type === 'deposit' ? 'var(--up)' : 'var(--down)' }}
                          >
                            {f.type === 'deposit' ? '+' : '-'}
                            {fmtCurrency(f.amount)}
                          </td>
                          <td className="text-xs text-[var(--text-secondary)]">{f.note || '-'}</td>
                          <td className="text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteFundFlow(f.id)}
                              className="text-xs text-[var(--down)] bg-transparent border-0 cursor-pointer"
                            >
                              {t('delete')}
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 固定利率与分段计息核对 + 沟通纪要 */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <section className="kh-card p-5">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">{t('fixedRate')}</h3>
                <div className="mt-3 flex items-center gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    className="kh-input h-9 w-28 text-xs num"
                    placeholder={tr(lang, '例如 12.00', '例如 12.00', 'e.g. 12.00')}
                    value={
                      rateInput !== ''
                        ? rateInput
                        : selectedInvestor.fixedRate != null
                          ? (selectedInvestor.fixedRate * 100).toFixed(2)
                          : ''
                    }
                    onChange={(e) => setRateInput(e.target.value)}
                  />
                  <span className="text-sm text-[var(--text-secondary)]">%</span>
                  <button
                    type="button"
                    onClick={handleSaveFixedRate}
                    className="kh-btn kh-btn-primary kh-btn-sm"
                  >
                    {t('saveFixedRate')}
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
                  <div className="kh-subcard p-2.5 min-w-0">
                    <div className="text-[var(--text-tertiary)] leading-snug">{t('accruedInterest')}</div>
                    <div className="num mt-1 font-bold text-[var(--text-primary)]">
                      {fmtCurrencyExact(selectedAnalytics.interest.totalAccrued)}
                    </div>
                  </div>
                  <div className="kh-subcard p-2.5 min-w-0">
                    <div className="text-[var(--text-tertiary)] leading-snug">{t('paidInterest')}</div>
                    <div className="num mt-1 font-bold text-[var(--up)]">
                      {fmtCurrencyExact(selectedAnalytics.interest.totalPaid)}
                    </div>
                  </div>
                  <div className="kh-subcard p-2.5 min-w-0">
                    <div className="text-[var(--text-tertiary)] leading-snug">
                      {selectedAnalytics.interest.unpaidBalance < 0
                        ? tr(lang, '已预付抵扣', '已預付抵扣', 'Prepaid Credit')
                        : t('unpaidInterest')}
                    </div>
                    <div
                      className="num mt-1 font-bold"
                      style={{
                        color:
                          selectedAnalytics.interest.unpaidBalance > 0
                            ? 'var(--orange-500)'
                            : 'var(--up)',
                      }}
                    >
                      {fmtCurrencyExact(
                        selectedAnalytics.interest.unpaidBalance < 0
                          ? Math.abs(selectedAnalytics.interest.unpaidBalance)
                          : selectedAnalytics.interest.unpaidBalance
                      )}
                    </div>
                  </div>
                </div>
              </section>

              <section className="kh-card p-5">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  {t('noticesTitle')}
                </h3>
                <form onSubmit={handleAddNotice} className="mt-3 flex flex-col gap-2">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[138px_1fr]">
                    <input
                      type="date"
                      className="kh-input h-9 text-xs num"
                      value={noticeDate}
                      onChange={(e) => setNoticeDate(e.target.value)}
                    />
                    <input
                      type="text"
                      className="kh-input h-9 text-xs"
                      placeholder={tr(lang, '纪要标题', '紀要標題', 'Notice title')}
                      value={noticeTitle}
                      onChange={(e) => setNoticeTitle(e.target.value)}
                      required
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      className="kh-input h-9 text-xs flex-1"
                      placeholder={tr(lang, '纪要详情', '紀要詳情', 'Notice details')}
                      value={noticeDetail}
                      onChange={(e) => setNoticeDetail(e.target.value)}
                    />
                    <button type="submit" className="kh-btn kh-btn-primary kh-btn-sm">
                      {t('add')}
                    </button>
                  </div>
                </form>
                <div className="mt-3 flex max-h-[140px] flex-col gap-2 overflow-y-auto">
                  {selectedInvestor.notices.map((n) => (
                    <div
                      key={n.id}
                      className="kh-subcard flex items-start justify-between gap-2 p-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {n.title}{' '}
                          <span className="num font-normal text-[var(--text-tertiary)]">
                            {n.date}
                          </span>
                        </div>
                        <div className="text-[var(--text-secondary)] truncate">{n.detail}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteNotice(n.id)}
                        className="text-[var(--down)] bg-transparent border-0 cursor-pointer shrink-0"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        ) : (
          <div className="kh-card p-10 text-center text-sm text-[var(--text-tertiary)]">
            {t('noData')}
          </div>
        )}
      </div>

      {/* 选中投资人的日报预览弹窗 */}
      {previewDailyOpen && selectedInvestor && (
        <ReportPreviewModal
          mode="daily"
          slice={buildInvestorSlice(data, selectedInvestor)}
          lang={lang}
          onClose={() => setPreviewDailyOpen(false)}
        />
      )}

      {/* 新增 / 编辑投资者弹窗（密码编辑时不再强制必填） */}
      {modalMode && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setModalMode(null)}
        >
          <div className="kh-card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {modalMode === 'add' ? t('addInvestor') : t('editInvestor')}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="bg-transparent border-0 text-[var(--text-secondary)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveProfile} className="flex flex-col gap-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t('nameOrAlias')}
                </label>
                <input
                  type="text"
                  className="kh-input"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {modalMode === 'add'
                    ? tr(
                        lang,
                        '登录与加密口令（至少 6 位）',
                        '登入與加密口令（至少 6 位）',
                        'Login & Vault Password (min 6 chars)'
                      )
                    : tr(
                        lang,
                        '重设登录与加密口令（留空保持原密码）',
                        '重設登入與加密口令（留空保持原密碼）',
                        'Reset Login & Vault Password (blank to keep current)'
                      )}
                </label>
                <input
                  type="password"
                  className="kh-input"
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  required={modalMode === 'add'}
                  minLength={modalMode === 'add' ? 6 : undefined}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {tr(
                    lang,
                    '登录别名（逗号分隔，可选）',
                    '登入別名（逗號分隔，可選）',
                    'Login Aliases (comma-separated, optional)'
                  )}
                </label>
                <input
                  type="text"
                  className="kh-input"
                  placeholder={tr(lang, '例如 zhangsan, zs', '例如 zhangsan, zs', 'e.g. alice, a01')}
                  value={formAliases}
                  onChange={(e) => setFormAliases(e.target.value)}
                />
              </div>
              {!(modalMode === 'edit' && selectedInvestor?.demo) && (
                <div className="kh-subcard p-3 flex flex-col gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                      {t('investorRoleLabel')}
                    </label>
                    <select
                      className="kh-input h-9 text-xs"
                      value={formRole}
                      onChange={(e) => {
                        const next = e.target.value as InvestorRole;
                        setFormRole(next);
                        setFormPrincipalProtected(next === 'fixed_protected');
                      }}
                    >
                      <option value="fixed_protected">{t('roleOptionProtected')}</option>
                      <option value="self">{t('roleOptionSelf')}</option>
                      <option value="aggregate">{t('roleOptionAggregate')}</option>
                    </select>
                  </div>
                  <label className="flex items-start gap-2 cursor-pointer text-xs text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      className="mt-0.5 accent-[var(--brand)]"
                      checked={formPrincipalProtected}
                      onChange={(e) => setFormPrincipalProtected(e.target.checked)}
                    />
                    <span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {t('principalProtectedLabel')}
                      </span>
                      <span className="block text-[0.7rem] text-[var(--text-tertiary)] mt-0.5">
                        {t('principalProtectedHint')}
                      </span>
                    </span>
                  </label>
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t('joinedAt')}
                </label>
                <input
                  type="date"
                  className="kh-input num"
                  value={formJoinedAt}
                  onChange={(e) => setFormJoinedAt(e.target.value)}
                />
              </div>
              <div className="mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="kh-btn kh-btn-ghost"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="kh-btn kh-btn-primary"
                >
                  {savingProfile ? t('loading') : t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
