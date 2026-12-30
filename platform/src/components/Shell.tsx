import React, { useState } from 'react';
import {
  ArrowLeft,
  Clock,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { VERSION_CHANGELOG, type I18nKey, type Lang } from '../i18n/dict';
import { localizeInvestorName } from '../i18n/localize';
import type { ActiveSession } from '../core/storage';

export interface NavItemDef {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: string | number;
  group?: 'primary' | 'manage';
}

interface ShellProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  onWipNotice?: (featureLabel: string) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  t: (key: I18nKey, params?: Record<string, string | number>) => string;
  session: ActiveSession | null;
  onLogout: () => void;
  navItems: NavItemDef[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  snapshotDate: string;
  hasUnsavedDraft?: boolean;
  flash?: { message: string; type: 'success' | 'error' | 'info' | 'warning' } | null;
  onClearFlash?: () => void;
  children: React.ReactNode;
}

export function Shell({
  lang,
  onChangeLang,
  onWipNotice,
  theme,
  onToggleTheme,
  t,
  session,
  onLogout,
  navItems,
  activeTab,
  onSelectTab,
  snapshotDate,
  hasUnsavedDraft,
  flash,
  onClearFlash,
  children,
}: ShellProps) {
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const showSidebar = Boolean(session && navItems.length > 0);
  const activeNav = navItems.find((item) => item.id === activeTab);

  const primaryNav = navItems.filter((item) => item.group !== 'manage');
  const manageNav = navItems.filter((item) => item.group === 'manage');
  const showInvestorBottomNav = Boolean(
    showSidebar && session?.role === 'investor' && primaryNav.length > 0 && primaryNav.length <= 5
  );

  const renderLangSwitch = () => (
    <div className="lang-switch" role="group" aria-label="Language">
      <button
        type="button"
        className={`lang ${lang === 'zh' ? 'active' : ''}`}
        onClick={() => onChangeLang('zh')}
      >
        <span>简</span>
        <span className="full">
          <span>简体中文</span>
        </span>
      </button>
      <button
        type="button"
        className={`lang ${lang === 'zh-hant' ? 'active' : ''}`}
        onClick={() => onChangeLang('zh-hant')}
      >
        <span>繁</span>
        <span className="full">
          <span>繁體中文</span>
        </span>
      </button>
      <button
        type="button"
        className={`lang ${lang === 'en' ? 'active' : ''}`}
        onClick={() => onChangeLang('en')}
      >
        <span>EN</span>
        <span className="full">
          <span>English</span>
        </span>
      </button>
    </div>
  );

  const renderNavButton = (item: NavItemDef) => {
    const active = item.id === activeTab;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onSelectTab(item.id);
          setMobileMenuOpen(false);
        }}
        className="kh-squircle relative flex w-full items-center justify-between gap-2.5 rounded-[10px] px-3 py-2 text-left text-[0.84rem] transition-colors cursor-pointer border-0"
        style={{
          background: active ? 'var(--brand-soft)' : 'transparent',
          color: active ? 'var(--brand)' : 'var(--text-secondary)',
          fontWeight: active ? 650 : 500,
        }}
      >
        {active && (
          <span
            className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full"
            style={{ background: 'var(--brand)' }}
          />
        )}
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="shrink-0 opacity-85">{item.icon}</span>
          <span className="truncate">{item.label}</span>
        </span>
        {item.badge !== undefined && (
          <span
            className="num rounded-[6px] px-1.5 py-0.5 text-[0.68rem] font-medium"
            style={{
              background: active ? 'var(--surface)' : 'var(--surface-3)',
              color: active ? 'var(--brand)' : 'var(--text-tertiary)',
            }}
          >
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  /* ── 未登录态：极简顶栏 + 居中登录画布 ── */
  if (!showSidebar) {
    return (
      <div className="relative min-h-screen flex flex-col">
        <div className="bg-backdrop" aria-hidden="true" />

        <header className="no-print relative z-20 border-b border-[var(--border)] bg-[var(--topbar-bg)] backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between gap-2 px-3.5 sm:gap-3 sm:px-6">
            <a
              href={`./index.html?lang=${lang}`}
              className="flex items-center gap-2 sm:gap-2.5 no-underline min-w-0"
              title={t('backHome')}
            >
              <div
                className="kh-squircle flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center text-xs font-extrabold tracking-wide text-white"
                style={{ borderRadius: '10px', background: 'var(--brand)' }}
              >
                KH
              </div>
              <div className="min-w-0">
                <div className="truncate text-[0.86rem] sm:text-[0.94rem] font-bold tracking-tight text-[var(--text-primary)] leading-tight">
                  {t('brandName')}
                </div>
                <div className="hidden sm:block truncate text-[0.66rem] font-medium tracking-[0.09em] uppercase text-[var(--text-tertiary)]">
                  {t('brandSubtitle')}
                </div>
              </div>
            </a>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {renderLangSwitch()}
              <button
                type="button"
                onClick={onToggleTheme}
                title={t('switchTheme')}
                className="kh-squircle inline-flex h-[36px] w-[36px] sm:h-[38px] sm:w-[38px] items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                style={{ color: theme === 'dark' ? '#f5b942' : 'var(--text-secondary)' }}
              >
                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              </button>
            </div>
          </div>
        </header>

        <div className="relative z-10 flex-1 flex flex-col justify-center mx-auto w-full max-w-[1120px] px-3.5 py-4 sm:px-6 sm:py-8">
          {flash && (
            <div
              role="status"
              className="no-print kh-squircle fixed top-[76px] right-4 sm:right-7 z-50 flex max-w-md items-center justify-between gap-3 rounded-[12px] border px-4 py-2.5 text-xs font-medium shadow-lg backdrop-blur-md"
              style={{
                background: 'var(--surface)',
                color:
                  flash.type === 'success'
                    ? 'var(--up)'
                    : flash.type === 'error'
                      ? 'var(--down)'
                      : flash.type === 'warning'
                        ? 'var(--warn)'
                        : 'var(--brand)',
                borderColor:
                  flash.type === 'success'
                    ? 'var(--up-border)'
                    : flash.type === 'error'
                      ? 'var(--down-border)'
                      : flash.type === 'warning'
                        ? 'var(--warn-border)'
                        : 'var(--brand-border)',
              }}
            >
              <span>{flash.message}</span>
              {onClearFlash && (
                <button
                  type="button"
                  onClick={onClearFlash}
                  className="opacity-70 hover:opacity-100 cursor-pointer bg-transparent border-0 text-current"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )}
          <main className="min-w-0">{children}</main>
        </div>

        {changelogOpen && (
          <ChangelogModal
            lang={lang}
            snapshotDate={snapshotDate}
            t={t}
            onClose={() => setChangelogOpen(false)}
          />
        )}
      </div>
    );
  }

  /* ── 已登录态：全高固定侧栏 + 清爽顶部工具条（无悬浮双边框嵌套） ── */
  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        {/* 品牌头 */}
        <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-4">
          <a
            href={`./index.html?lang=${lang}`}
            className="flex items-center gap-2.5 no-underline min-w-0"
            title={t('backHome')}
          >
            <div
              className="kh-squircle flex h-8 w-8 shrink-0 items-center justify-center text-[0.72rem] font-extrabold tracking-wide text-white"
              style={{ borderRadius: '9px', background: 'var(--brand)' }}
            >
              KH
            </div>
            <div className="min-w-0">
              <div className="truncate text-[0.9rem] font-bold tracking-tight text-[var(--text-primary)] leading-tight">
                {t('brandName')}
              </div>
              <div className="truncate text-[0.62rem] font-medium tracking-[0.09em] uppercase text-[var(--text-tertiary)]">
                {t('brandSubtitle')}
              </div>
            </div>
          </a>
          <button
            type="button"
            className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-[9px] border border-[var(--border)] bg-transparent text-[var(--text-secondary)] cursor-pointer"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close Menu"
          >
            <X size={16} />
          </button>
        </div>

        {/* 导航菜单 */}
        <div className="px-3 py-4">
          <nav className="flex flex-col gap-0.5">
            {primaryNav.map(renderNavButton)}
          </nav>

          {manageNav.length > 0 && (
            <div className="mt-5 pt-4 border-t border-[var(--border-subtle)]">
              <div className="px-3 pb-1.5 text-[0.68rem] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {lang === 'en' ? 'Operations' : lang === 'zh-hant' ? '帳務維護' : '账务维护'}
              </div>
              <nav className="flex flex-col gap-0.5">
                {manageNav.map(renderNavButton)}
              </nav>
            </div>
          )}
        </div>
      </div>

      {/* 底部身份与快捷工具 */}
      <div className="border-t border-[var(--border-subtle)] p-3.5">
        <div className="kh-subcard p-3">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <span className="text-[0.82rem] font-bold text-[var(--text-primary)] leading-snug break-words">
              {session?.displayName ? localizeInvestorName(session.displayName, lang) : ''}
            </span>
            <span
              className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-[0.65rem] font-semibold shrink-0"
              style={{
                background:
                  session?.securityMode === 'vault'
                    ? 'var(--up-bg)'
                    : session?.securityMode === 'demo'
                      ? 'var(--info-bg)'
                      : 'var(--warn-bg)',
                color:
                  session?.securityMode === 'vault'
                    ? 'var(--up)'
                    : session?.securityMode === 'demo'
                      ? 'var(--info)'
                      : 'var(--warn)',
              }}
            >
              {session?.securityMode === 'vault' ? (
                <ShieldCheck size={10} />
              ) : session?.securityMode === 'demo' ? (
                <Sparkles size={10} />
              ) : (
                <ShieldAlert size={10} />
              )}
              {session?.securityMode === 'vault'
                ? t('vaultBadge')
                : session?.securityMode === 'demo'
                  ? t('demoBadge')
                  : t('transitionBadge')}
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[0.7rem] text-[var(--text-tertiary)]">
            <span>{t('snapshotLabel')}</span>
            <span className="num font-medium text-[var(--text-secondary)]">{snapshotDate}</span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-1 text-[0.74rem] text-[var(--text-tertiary)]">
          <a
            href={`./index.html?lang=${lang}`}
            className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] no-underline transition-colors"
          >
            <ArrowLeft size={12} />
            <span>{t('backHome')}</span>
          </a>
          <button
            type="button"
            onClick={() => setChangelogOpen(true)}
            className="inline-flex items-center gap-1 bg-transparent border-0 text-current hover:text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            <Clock size={11} />
            <span className="num">v2.1</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1 bg-transparent border-0 text-current hover:text-[var(--down)] cursor-pointer transition-colors"
          >
            <LogOut size={12} />
            <span>{t('logout')}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen flex bg-[var(--bg)]">
      <div className="bg-backdrop" aria-hidden="true" />

      {/* 桌面端固定左侧栏 */}
      <aside className="no-print hidden lg:flex lg:w-[256px] lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen border-r border-[var(--border)] bg-[var(--sidebar-bg)] z-30">
        {sidebarContent}
      </aside>

      {/* 移动端抽屉遮罩 */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex lg:hidden bg-black/40 backdrop-blur-[2px]"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-[268px] max-w-[84vw] h-full bg-[var(--sidebar-bg)] border-r border-[var(--border)] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* 右侧主区（不建低层级 z-index 堆叠上下文，确保子页面弹窗始终浮于侧栏之上） */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* 顶部轻量工具条 */}
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--topbar-bg)] px-3.5 backdrop-blur-md sm:gap-3 sm:px-7">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] cursor-pointer"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Menu"
            >
              <Menu size={17} />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="truncate text-[0.84rem] sm:text-[0.9rem] font-semibold text-[var(--text-primary)]">
                {activeNav?.label || t('brandName')}
              </span>
              {hasUnsavedDraft && session?.role === 'admin' && (
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-[6px] px-2 py-0.5 text-[0.7rem] font-semibold bg-[var(--warn-bg)] text-[var(--warn)] shrink-0">
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  {t('unsavedDraft')}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {renderLangSwitch()}
            <button
              type="button"
              onClick={onToggleTheme}
              title={t('switchTheme')}
              className="kh-squircle inline-flex h-[36px] w-[36px] sm:h-[38px] sm:w-[38px] items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              style={{ color: theme === 'dark' ? '#f5b942' : 'var(--text-secondary)' }}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>

        {/* 主内容画布：宽松留白与清晰最大宽度（投资者端手机底部预留快捷导航空间） */}
        <div
          className={`mx-auto w-full max-w-[1280px] flex-1 px-4 pt-5 sm:px-7 sm:pt-7 ${
            showInvestorBottomNav ? 'pb-24 lg:pb-7' : 'pb-6 sm:pb-7'
          }`}
        >
          {flash && (
            <div
              role="status"
              className="no-print kh-squircle fixed top-[76px] right-4 sm:right-7 z-50 flex max-w-md items-center justify-between gap-3 rounded-[12px] border px-4 py-2.5 text-xs font-medium shadow-lg backdrop-blur-md"
              style={{
                background: 'var(--surface)',
                color:
                  flash.type === 'success'
                    ? 'var(--up)'
                    : flash.type === 'error'
                      ? 'var(--down)'
                      : flash.type === 'warning'
                        ? 'var(--warn)'
                        : 'var(--brand)',
                borderColor:
                  flash.type === 'success'
                    ? 'var(--up-border)'
                    : flash.type === 'error'
                      ? 'var(--down-border)'
                      : flash.type === 'warning'
                        ? 'var(--warn-border)'
                        : 'var(--brand-border)',
              }}
            >
              <span>{flash.message}</span>
              {onClearFlash && (
                <button
                  type="button"
                  onClick={onClearFlash}
                  className="opacity-70 hover:opacity-100 cursor-pointer bg-transparent border-0 text-current"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )}

          <main className="min-w-0">{children}</main>
        </div>

        {/* 移动端吸底快捷导航（仅投资者端显示，支持安全区适配） */}
        {showInvestorBottomNav && (
          <nav
            aria-label="Mobile Navigation"
            className="no-print kh-bottom-nav fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--topbar-bg)] backdrop-blur-md lg:hidden"
          >
            <div
              className="mx-auto grid max-w-lg items-stretch"
              style={{ gridTemplateColumns: `repeat(${primaryNav.length}, minmax(0, 1fr))` }}
            >
              {primaryNav.map((item) => {
                const active = item.id === activeTab;
                const shortLabel =
                  lang === 'en'
                    ? item.id === 'overview'
                      ? 'Overview'
                      : item.id === 'positions'
                        ? 'Positions'
                        : item.id === 'interest'
                          ? 'Flows'
                          : 'Notices'
                    : item.label;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className="relative flex min-h-[56px] flex-col items-center justify-center gap-1 border-0 bg-transparent px-1 py-2 transition-colors cursor-pointer"
                    style={{
                      color: active ? 'var(--brand)' : 'var(--text-tertiary)',
                    }}
                  >
                    {active && (
                      <span
                        className="absolute top-0 left-1/2 h-[2.5px] w-7 -translate-x-1/2 rounded-b-full"
                        style={{ background: 'var(--brand)' }}
                      />
                    )}
                    <span className="shrink-0">{item.icon}</span>
                    <span
                      className="max-w-full truncate text-[0.68rem] leading-tight"
                      style={{ fontWeight: active ? 700 : 500 }}
                    >
                      {shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </div>

      {changelogOpen && (
        <ChangelogModal
          lang={lang}
          snapshotDate={snapshotDate}
          t={t}
          onClose={() => setChangelogOpen(false)}
        />
      )}
    </div>
  );
}

function ChangelogModal({
  lang,
  snapshotDate,
  t,
  onClose,
}: {
  lang: Lang;
  snapshotDate: string;
  t: (key: I18nKey, params?: Record<string, string | number>) => string;
  onClose: () => void;
}) {
  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={t('changelogTitle')}
      onClick={onClose}
    >
      <div className="kh-card w-full max-w-lg p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              {t('changelogTitle')}
            </h3>
            <p className="text-xs text-[var(--text-tertiary)] mt-0.5">
              {t('snapshotLabel')}: <span className="num">{snapshotDate}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
        <div className="flex max-h-[60vh] flex-col gap-2.5 overflow-y-auto pr-1">
          {VERSION_CHANGELOG.map((item, idx) => (
            <div
              key={item.version}
              className="kh-subcard p-3.5"
              style={
                idx === 0
                  ? {
                      borderColor: 'var(--brand-border)',
                      background: 'var(--brand-soft)',
                    }
                  : undefined
              }
            >
              <div className="flex items-center justify-between gap-2">
                <span className="num text-xs font-bold text-[var(--brand)]">{item.version}</span>
                <span className="num text-xs text-[var(--text-tertiary)]">{item.date}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {item[lang]}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
