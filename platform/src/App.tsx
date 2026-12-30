import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Briefcase,
  FileText,
  Layers,
  LayoutDashboard,
  MessageSquare,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Shell, type NavItemDef } from './components/Shell';
import { LoginPage } from './pages/LoginPage';
import { InvestorPortal, type InvestorTab } from './pages/investor/InvestorPortal';
import { AdminOverview } from './pages/admin/AdminOverview';
import { AdminInvestors } from './pages/admin/AdminInvestors';
import { AdminProducts } from './pages/admin/AdminProducts';
import { AdminValuation } from './pages/admin/AdminValuation';
import { AdminPayouts } from './pages/admin/AdminPayouts';
import { AdminVaultPublisher } from './pages/admin/AdminVaultPublisher';
import { ProductDetailView } from './components/ProductDetailView';
import { createTranslator, type Lang } from './i18n/dict';
import {
  authenticateUser,
  clearAdminDraft,
  clearTabSession,
  hasAdminDraft,
  loadDemoSlice,
  loadTabSessionMeta,
  probeSiteStatus,
  restoreTabSession,
  saveAdminDraft,
  saveTabSession,
  type ActiveSession,
  type SiteBootStatus,
  type TabSessionAuth,
} from './core/storage';
import { buildInvestorSlice } from './core/vault';
import type { InvestorSliceV2, PlatformDataV2 } from './core/schema';

type AdminTab =
  | 'overview'
  | 'investors'
  | 'products'
  | 'product-detail'
  | 'valuation'
  | 'payouts'
  | 'vault';

function readInitialLang(): Lang {
  const urlLang = new URLSearchParams(window.location.search).get('lang');
  if (urlLang === 'zh' || urlLang === 'zh-hant' || urlLang === 'en' || urlLang === 'hant') {
    const normalized: Lang = urlLang === 'hant' ? 'zh-hant' : urlLang;
    localStorage.setItem('cj-lang', normalized);
    return normalized;
  }
  const saved = localStorage.getItem('cj-lang');
  if (saved === 'hant') return 'zh-hant';
  if (saved === 'zh' || saved === 'zh-hant' || saved === 'en') return saved;
  return 'zh';
}

function readInitialTheme(): 'light' | 'dark' {
  const saved = localStorage.getItem('cj-theme');
  return saved === 'dark' ? 'dark' : 'light';
}

function parseHashTab(): string {
  const h = window.location.hash.replace(/^#\/?/, '');
  const parts = h.split('/');
  return parts[1] || 'overview';
}

export function App() {
  const [lang, setLang] = useState<Lang>(readInitialLang);
  const [theme, setTheme] = useState<'light' | 'dark'>(readInitialTheme);
  const [bootStatus, setBootStatus] = useState<SiteBootStatus>({
    hasVaultManifest: false,
    vaultManifest: null,
    hasLegacyPlaintext: false,
    hasDemoData: true,
    snapshotDate: '',
    platformName: '恺皓资本资产平台',
  });
  const [loading, setLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [restoringSession, setRestoringSession] = useState<boolean>(() =>
    Boolean(loadTabSessionMeta())
  );

  const [session, setSession] = useState<ActiveSession | null>(null);
  const [tabAuth, setTabAuth] = useState<TabSessionAuth | null>(null);
  const [adminData, setAdminData] = useState<PlatformDataV2 | null>(null);
  const [investorSlice, setInvestorSlice] = useState<InvestorSliceV2 | null>(null);
  const [activeTab, setActiveTab] = useState<string>(parseHashTab);
  const [selectedProductId, setSelectedProductId] = useState<string>('NEW-1776613360355');
  const [unsavedDraft, setUnsavedDraft] = useState<boolean>(hasAdminDraft);
  const [flash, setFlash] = useState<{
    message: string;
    type: 'success' | 'error' | 'info' | 'warning';
  } | null>(null);

  const t = useMemo(() => createTranslator(lang), [lang]);

  const showFlash = useCallback(
    (message: string, type: 'success' | 'error' | 'info' | 'warning' = 'info') => {
      setFlash({ message, type });
    },
    []
  );

  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(null), 4200);
    return () => window.clearTimeout(timer);
  }, [flash]);

  // 同步文档标题、lang 属性与 URL 查询参数（防止带 ?lang=zh 刷新时覆盖用户刚切换的语言）
  useEffect(() => {
    document.title = t('platformTitle');
    document.documentElement.lang =
      lang === 'zh-hant' ? 'zh-TW' : lang === 'en' ? 'en' : 'zh-CN';
    localStorage.setItem('cj-lang', lang);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('lang') && url.searchParams.get('lang') !== lang) {
        url.searchParams.set('lang', lang);
        window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // ignore non-standard URLs
    }
  }, [lang, t]);

  // 同步深浅色主题
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('cj-theme', theme);
  }, [theme]);

  // 启动探测静态部署状态，并在同标签页刷新时保持登录且强制拉取最新远端数据
  useEffect(() => {
    let active = true;
    probeSiteStatus().then(async (status) => {
      if (!active) return;
      setBootStatus(status);
      const restored = await restoreTabSession(status);
      if (!active) return;
      if (restored) {
        setSession(restored.session);
        setTabAuth(restored.auth);
        setAdminData(restored.adminData ?? null);
        setInvestorSlice(restored.investorSlice ?? null);
        setUnsavedDraft(hasAdminDraft());
      }
      setRestoringSession(false);
    });
    return () => {
      active = false;
    };
  }, []);

  // Hash 路由同步，支持浏览器前进后退
  useEffect(() => {
    const onHash = () => {
      const next = parseHashTab();
      if (next) setActiveTab(next);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigateTab = useCallback(
    (tabId: string) => {
      setActiveTab(tabId);
      const prefix = session?.role === 'admin' ? 'admin' : 'investor';
      window.location.hash = `#/${prefix}/${tabId}`;
    },
    [session?.role]
  );

  const handleLogin = useCallback(
    async (role: 'investor' | 'admin', identifier: string, password: string) => {
      setLoading(true);
      setLoginError(null);
      try {
        const res = await authenticateUser({
          role,
          identifier,
          password,
          bootStatus,
        });
        if (!res.ok) {
          const msg =
            res.reason === 'locked'
              ? t('loginLocked', { n: res.minutesLeft ?? 5 })
              : res.reason === 'no-data'
                ? t('loginNoData')
                : t('loginFailed', { n: res.remaining ?? 0 });
          setLoginError(msg);
          showFlash(msg, 'error');
          return;
        }
        setSession(res.session);
        setTabAuth(res.auth);
        saveTabSession({ session: res.session, auth: res.auth });
        if (res.adminData) {
          setAdminData(res.adminData);
          setInvestorSlice(null);
          setUnsavedDraft(hasAdminDraft());
          setActiveTab('overview');
          window.location.hash = '#/admin/overview';
        } else if (res.investorSlice) {
          setInvestorSlice(res.investorSlice);
          setActiveTab('overview');
          window.location.hash = '#/investor/overview';
        }
        showFlash(t('loginSuccess'), 'success');
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? `${t('loginVerifyError')} (${err.message})`
            : t('loginVerifyError');
        setLoginError(msg);
        showFlash(msg, 'error');
      } finally {
        setLoading(false);
      }
    },
    [bootStatus, showFlash, t]
  );

  const handleEnterDemo = useCallback(async () => {
    setLoading(true);
    setLoginError(null);
    try {
      const slice = await loadDemoSlice();
      if (!slice) {
        setLoginError(t('loginNoData'));
        showFlash(t('loginNoData'), 'error');
        return;
      }
      const demoSession: ActiveSession = {
        role: 'investor',
        userId: slice.investor.id,
        displayName: slice.investor.name,
        securityMode: 'demo',
        isDemo: true,
      };
      const demoAuth: TabSessionAuth = { mode: 'demo', role: 'investor' };
      setSession(demoSession);
      setTabAuth(demoAuth);
      saveTabSession({ session: demoSession, auth: demoAuth });
      setInvestorSlice(slice);
      setActiveTab('overview');
      window.location.hash = '#/investor/overview';
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? `${t('demoEnterError')} (${err.message})`
          : t('demoEnterError');
      setLoginError(msg);
      showFlash(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [showFlash, t]);

  const handleLogout = useCallback(() => {
    clearTabSession();
    setSession(null);
    setTabAuth(null);
    setAdminData(null);
    setInvestorSlice(null);
    setActiveTab('overview');
    window.location.hash = '#/login';
  }, []);

  const handleUpdateAdminData = useCallback(
    (updater: (prev: PlatformDataV2) => PlatformDataV2, message?: string) => {
      setAdminData((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        saveAdminDraft(next, bootStatus.vaultManifest?.updatedAt);
        setUnsavedDraft(true);
        return next;
      });
      if (message) showFlash(message, 'success');
    },
    [bootStatus.vaultManifest?.updatedAt, showFlash]
  );

  const handlePreviewInvestor = useCallback(
    (investorId: string) => {
      if (!adminData || !session || session.role !== 'admin') return;
      const inv = adminData.investors.find((i) => i.id === investorId);
      if (!inv) return;
      const slice = buildInvestorSlice(adminData, inv);
      const previewSession: ActiveSession = {
        role: 'investor',
        userId: inv.id,
        displayName: inv.name,
        securityMode: session.securityMode,
        isDemo: inv.demo,
        isAdminPreview: true,
        adminSnapshot: {
          userId: session.userId,
          displayName: session.displayName,
          securityMode: session.securityMode,
        },
      };
      setInvestorSlice(slice);
      setSession(previewSession);
      if (tabAuth) {
        const nextAuth: TabSessionAuth = { ...tabAuth, previewInvestorId: inv.id };
        setTabAuth(nextAuth);
        saveTabSession({ session: previewSession, auth: nextAuth });
      }
      setActiveTab('overview');
      window.location.hash = '#/investor/overview';
    },
    [adminData, session, tabAuth]
  );

  const handleReturnToAdmin = useCallback(() => {
    if (!session?.adminSnapshot) return;
    const restoredAdminSession: ActiveSession = {
      role: 'admin',
      userId: session.adminSnapshot.userId,
      displayName: session.adminSnapshot.displayName,
      securityMode: session.adminSnapshot.securityMode,
    };
    setSession(restoredAdminSession);
    if (tabAuth) {
      const nextAuth: TabSessionAuth = { ...tabAuth, previewInvestorId: null };
      setTabAuth(nextAuth);
      saveTabSession({ session: restoredAdminSession, auth: nextAuth });
    }
    setInvestorSlice(null);
    setActiveTab('investors');
    window.location.hash = '#/admin/investors';
  }, [session, tabAuth]);

  const handleInspectProduct = useCallback((productId: string) => {
    setSelectedProductId(productId);
    setActiveTab('product-detail');
    window.location.hash = '#/admin/product-detail';
  }, []);

  const handleDiscardDraft = useCallback(() => {
    clearAdminDraft();
    setUnsavedDraft(false);
    handleLogout();
    showFlash(t('draftClearedNotice'), 'info');
  }, [handleLogout, showFlash, t]);

  const [securityBannerDismissed, setSecurityBannerDismissed] = useState(false);

  const navItems: NavItemDef[] = useMemo(() => {
    if (!session) return [];
    if (session.role === 'admin') {
      return [
        { id: 'overview', label: t('navAdminOverview'), icon: <LayoutDashboard size={16} />, group: 'primary' },
        {
          id: 'product-detail',
          label: t('navAdminProductDetail'),
          icon: <Layers size={16} />,
          group: 'primary',
        },
        {
          id: 'investors',
          label: t('navAdminInvestors'),
          icon: <Users size={16} />,
          badge: adminData?.investors.length,
          group: 'manage',
        },
        {
          id: 'products',
          label: t('navAdminProducts'),
          icon: <Briefcase size={16} />,
          badge: adminData?.products.filter((p) => !p.demo).length,
          group: 'manage',
        },
        { id: 'valuation', label: t('navAdminValuation'), icon: <TrendingUp size={16} />, group: 'manage' },
        { id: 'payouts', label: t('navAdminPayouts'), icon: <Banknote size={16} />, group: 'manage' },
        { id: 'vault', label: t('navAdminVault'), icon: <ShieldCheck size={16} />, group: 'manage' },
      ];
    }
    return [
      { id: 'overview', label: t('navOverview'), icon: <LayoutDashboard size={16} />, group: 'primary' },
      { id: 'positions', label: t('navPositions'), icon: <Layers size={16} />, group: 'primary' },
      { id: 'interest', label: t('navInterest'), icon: <FileText size={16} />, group: 'primary' },
      { id: 'notices', label: t('navNotices'), icon: <MessageSquare size={16} />, group: 'primary' },
    ];
  }, [adminData, session, t]);

  const currentSnapshotDate =
    adminData?.snapshotDate || investorSlice?.snapshotDate || bootStatus.snapshotDate;

  const validInvestorTab: InvestorTab = (
    ['overview', 'positions', 'interest', 'notices'] as const
  ).includes(activeTab as InvestorTab)
    ? (activeTab as InvestorTab)
    : 'overview';

  const validAdminTab: AdminTab = (
    ['overview', 'investors', 'products', 'product-detail', 'valuation', 'payouts', 'vault'] as const
  ).includes(activeTab as AdminTab)
    ? (activeTab as AdminTab)
    : 'overview';

  const handleWipNotice = useCallback(
    (featureLabel: string) => {
      showFlash(t('wipFeatureToast', { feature: featureLabel }), 'info');
    },
    [showFlash, t]
  );

  return (
    <Shell
      lang={lang}
      onChangeLang={setLang}
      onWipNotice={handleWipNotice}
      theme={theme}
      onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
      t={t}
      session={session}
      onLogout={handleLogout}
      navItems={navItems}
      activeTab={session?.role === 'admin' ? validAdminTab : validInvestorTab}
      onSelectTab={navigateTab}
      snapshotDate={currentSnapshotDate}
      hasUnsavedDraft={unsavedDraft}
      flash={flash}
      onClearFlash={() => setFlash(null)}
    >
      {!session && restoringSession && (
        <div className="flex min-h-[240px] items-center justify-center text-xs text-[var(--text-tertiary)]">
          {t('syncingSession')}
        </div>
      )}

      {!session && !restoringSession && (
        <LoginPage
          t={t}
          bootStatus={bootStatus}
          loading={loading}
          errorMessage={loginError}
          onClearError={() => setLoginError(null)}
          onLogin={handleLogin}
          onEnterDemo={handleEnterDemo}
        />
      )}

      {session?.role === 'investor' && investorSlice && (
        <InvestorPortal
          slice={investorSlice}
          activeTab={validInvestorTab}
          theme={theme}
          lang={lang}
          t={t}
          isAdminPreview={session.isAdminPreview}
          onReturnToAdmin={handleReturnToAdmin}
          onSelectTab={navigateTab}
          onWipNotice={handleWipNotice}
        />
      )}

      {session?.role === 'admin' && adminData && (
        <div className="flex flex-col gap-6">
          {bootStatus.hasLegacyPlaintext && !securityBannerDismissed && validAdminTab !== 'vault' && (
            <div
              className="kh-squircle flex flex-wrap items-center justify-between gap-3 rounded-[12px] border px-4 py-2.5 text-xs"
              style={{
                borderColor: 'var(--warn-border)',
                background: 'var(--warn-bg)',
                color: 'var(--warn)',
              }}
            >
              <span className="leading-relaxed font-medium">{t('adminSecurityWarn')}</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => navigateTab('vault')}
                  className="kh-btn kh-btn-ghost kh-btn-sm"
                  style={{ borderColor: 'var(--warn-border)', color: 'var(--warn)', background: 'var(--surface)' }}
                >
                  {t('navAdminVault')}
                </button>
                <button
                  type="button"
                  onClick={() => setSecurityBannerDismissed(true)}
                  className="text-xs opacity-70 hover:opacity-100 bg-transparent border-0 text-current cursor-pointer px-1"
                  aria-label={t('close')}
                >
                  ×
                </button>
              </div>
            </div>
          )}

          {validAdminTab === 'overview' && (
            <AdminOverview
              data={adminData}
              theme={theme}
              lang={lang}
              t={t}
              onInspectProduct={handleInspectProduct}
              onOpenDailyReportSettings={() => navigateTab('investors')}
            />
          )}
          {validAdminTab === 'investors' && (
            <AdminInvestors
              data={adminData}
              onUpdateData={handleUpdateAdminData}
              onPreviewInvestor={handlePreviewInvestor}
              lang={lang}
              t={t}
            />
          )}
          {validAdminTab === 'products' && (
            <AdminProducts
              data={adminData}
              onUpdateData={handleUpdateAdminData}
              onInspectProduct={handleInspectProduct}
              lang={lang}
              t={t}
            />
          )}
          {validAdminTab === 'product-detail' && (
            <ProductDetailView
              products={adminData.products}
              selectedProductId={selectedProductId}
              onSelectProduct={setSelectedProductId}
              profitRecords={adminData.profitRecords}
              commissionRecords={adminData.commissionRecords}
              benchmarks={adminData.benchmarks}
              theme={theme}
              lang={lang}
              t={t}
            />
          )}
          {validAdminTab === 'valuation' && (
            <AdminValuation
              data={adminData}
              onUpdateData={handleUpdateAdminData}
              lang={lang}
              t={t}
            />
          )}
          {validAdminTab === 'payouts' && (
            <AdminPayouts
              data={adminData}
              onUpdateData={handleUpdateAdminData}
              lang={lang}
              t={t}
            />
          )}
          {validAdminTab === 'vault' && (
            <AdminVaultPublisher
              data={adminData}
              onUpdateData={handleUpdateAdminData}
              hasUnsavedDraft={unsavedDraft}
              onDiscardDraft={handleDiscardDraft}
              lang={lang}
              t={t}
            />
          )}
        </div>
      )}
    </Shell>
  );
}
