import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Shield,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import type { I18nKey } from '../i18n/dict';
import type { SiteBootStatus } from '../core/storage';

interface LoginPageProps {
  t: (key: I18nKey, params?: Record<string, string | number>) => string;
  bootStatus: SiteBootStatus;
  loading: boolean;
  errorMessage?: string | null;
  onClearError?: () => void;
  onLogin: (role: 'investor' | 'admin', identifier: string, password: string) => Promise<void>;
  onEnterDemo: () => Promise<void>;
}

export function LoginPage({
  t,
  bootStatus,
  loading,
  errorMessage,
  onClearError,
  onLogin,
  onEnterDemo,
}: LoginPageProps) {
  const [role, setRole] = useState<'investor' | 'admin'>('investor');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  const toggleRole = (next: 'investor' | 'admin') => {
    setRole(next);
    setIdentifier('');
    setPassword('');
    onClearError?.();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim() || loading) return;
    await onLogin(role, identifier, password);
  };

  return (
    <div className="flex flex-col items-center justify-center w-full py-1 sm:py-4">
      {/* 方向 B：左右严格等高的私行对开画布（手机端表单置顶确保首屏即可直接登录） */}
      <div
        className="kh-squircle w-full max-w-[960px] grid grid-cols-1 lg:grid-cols-[1.06fr_0.94fr] items-stretch overflow-hidden border border-[var(--border)] bg-[var(--surface)]"
        style={{ borderRadius: '20px', boxShadow: 'var(--shadow-md)' }}
      >
        {/* 左侧（桌面）/ 下方（手机）：哑光炭黑私行品牌画布 */}
        <section
          className="order-2 lg:order-1 relative flex flex-col justify-between gap-5 sm:gap-8 p-6 sm:p-11 text-[#f5f3ef]"
          style={{
            background:
              'radial-gradient(ellipse 85% 55% at 12% 0%, rgba(212, 180, 131, 0.11), transparent 62%), linear-gradient(160deg, #1b1e24 0%, #13151a 56%, #0e1014 100%)',
          }}
        >
          <div>
            <div className="inline-flex items-center gap-2 text-[0.7rem] font-semibold tracking-[0.16em] uppercase text-[#d4b483]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#d4b483]" />
              <span>
                {t('brandSubtitle')} · {t('portalEyebrow')}
              </span>
            </div>

            <h1 className="mt-3.5 sm:mt-5 text-[1.45rem] sm:text-[2.05rem] font-extrabold tracking-[-0.025em] leading-[1.24] text-[#f8f7f4]">
              {t('portalHeading')}
            </h1>
            <p className="mt-2.5 sm:mt-3 max-w-[34ch] text-[0.84rem] sm:text-[0.88rem] leading-relaxed text-[#a8adb8]">
              {t('portalDesc')}
            </p>

            {/* 三条朴素直观的客户服务说明 */}
            <div className="mt-5 sm:mt-9 flex flex-col divide-y divide-white/[0.08] border-t border-white/[0.08]">
              <div className="py-3 sm:py-4">
                <div className="flex items-center gap-2 text-[0.84rem] sm:text-[0.85rem] font-semibold text-[#f3f1ec]">
                  <span className="h-1 w-1 rounded-full bg-[#d4b483]" />
                  <span>{t('loginBenefit1Title')}</span>
                </div>
                <div className="mt-1 pl-3 text-xs leading-relaxed text-[#8d93a0]">
                  {t('loginBenefit1Desc')}
                </div>
              </div>
              <div className="py-3 sm:py-4">
                <div className="flex items-center gap-2 text-[0.84rem] sm:text-[0.85rem] font-semibold text-[#f3f1ec]">
                  <span className="h-1 w-1 rounded-full bg-[#d4b483]" />
                  <span>{t('loginBenefit2Title')}</span>
                </div>
                <div className="mt-1 pl-3 text-xs leading-relaxed text-[#8d93a0]">
                  {t('loginBenefit2Desc')}
                </div>
              </div>
              <div className="pt-3 sm:pt-4">
                <div className="flex items-center gap-2 text-[0.84rem] sm:text-[0.85rem] font-semibold text-[#f3f1ec]">
                  <span className="h-1 w-1 rounded-full bg-[#d4b483]" />
                  <span>{t('loginBenefit3Title')}</span>
                </div>
                <div className="mt-1 pl-3 text-xs leading-relaxed text-[#8d93a0]">
                  {t('loginBenefit3Desc')}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-white/[0.08] pt-3.5 sm:pt-4 text-xs text-[#7e8594]">
            <span className="inline-flex items-center gap-2 text-[#c8ccd4]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#34d399]" />
              <span>{t('brandName')}</span>
            </span>
            <span className="num text-[#a8adb8]">
              {t('snapshotLabel')} {bootStatus.snapshotDate}
            </span>
          </div>
        </section>

        {/* 右侧（桌面）/ 顶部（手机）：纯净对称登录区 + 显眼克制的体验账户入口 */}
        <section className="order-1 lg:order-2 flex flex-col justify-between gap-5 sm:gap-7 p-5 sm:p-11 bg-[var(--surface)]">
          <div>
            <div className="mb-5 sm:mb-7 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[1.25rem] sm:text-[1.3rem] font-extrabold tracking-tight text-[var(--text-primary)]">
                  {role === 'investor' ? t('investorLogin') : t('adminLogin')}
                </h2>
                <p className="mt-1 text-xs text-[var(--text-tertiary)]">
                  {role === 'investor' ? t('loginInvestorSub') : t('loginAdminSub')}
                </p>
              </div>
              {role === 'admin' && (
                <button
                  type="button"
                  onClick={() => toggleRole('investor')}
                  className="kh-squircle inline-flex min-h-[36px] items-center gap-1 rounded-[8px] px-2.5 -mr-2 bg-transparent border-0 text-xs font-medium text-[var(--text-tertiary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer shrink-0 transition-colors"
                >
                  <ArrowLeft size={13} />
                  <span>{t('loginBack')}</span>
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                  {role === 'investor' ? t('nameOrAlias') : t('adminUsername')}
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
                    {role === 'investor' ? <User size={15} /> : <Shield size={15} />}
                  </span>
                  <input
                    type="text"
                    className="kh-input h-11"
                    style={{ paddingLeft: '40px' }}
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (errorMessage) onClearError?.();
                    }}
                    placeholder={
                      role === 'investor' ? t('namePlaceholder') : t('adminPlaceholder')
                    }
                    autoComplete="username"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t('password')}
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
                    <Lock size={15} />
                  </span>
                  <input
                    type={showPwd ? 'text' : 'password'}
                    className="kh-input h-11"
                    style={{ paddingLeft: '40px', paddingRight: '40px' }}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMessage) onClearError?.();
                    }}
                    placeholder={t('passwordPlaceholder')}
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-[7px] text-[var(--text-tertiary)] hover:text-[var(--text-primary)] bg-transparent border-0 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="kh-squircle rounded-[10px] border px-3.5 py-2.5 text-xs font-medium leading-relaxed"
                  style={{
                    background: 'var(--down-bg)',
                    borderColor: 'var(--down-border)',
                    color: 'var(--down)',
                  }}
                >
                  {errorMessage}
                </div>
              )}

              {/* 主操作按钮：哑光炭黑（浅色）/ 象牙白（深色），沉稳有质感 */}
              <button
                type="submit"
                disabled={loading}
                className="kh-squircle mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] border-0 text-[0.9rem] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{
                  background: 'var(--text-primary)',
                  color: 'var(--surface)',
                }}
              >
                <span>{loading ? t('loading') : t('login')}</span>
                {!loading && <ArrowRight size={15} />}
              </button>
            </form>

            {/* 显眼且高级的体验账户入口 */}
            {bootStatus.hasDemoData && role === 'investor' && (
              <div className="mt-5">
                <div className="relative mb-4 flex items-center justify-center">
                  <span className="w-full border-t border-[var(--border-subtle)]" />
                  <span className="bg-[var(--surface)] px-3 text-[0.7rem] text-[var(--text-muted)] shrink-0">
                    {t('loginOrPreview')}
                  </span>
                  <span className="w-full border-t border-[var(--border-subtle)]" />
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={onEnterDemo}
                  className="kh-squircle group flex w-full items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-left transition-all cursor-pointer"
                  style={{
                    borderColor: 'rgba(212, 180, 131, 0.45)',
                    background: 'rgba(212, 180, 131, 0.08)',
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="kh-squircle flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px]"
                      style={{
                        background: 'rgba(212, 180, 131, 0.18)',
                        color: '#b58d52',
                      }}
                    >
                      <Sparkles size={15} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[0.84rem] font-bold text-[var(--text-primary)] leading-tight">
                        {t('loginDemoCardTitle')}
                      </div>
                      <div className="mt-0.5 text-[0.72rem] leading-snug text-[var(--text-tertiary)]">
                        {t('loginDemoCardDesc')}
                      </div>
                    </div>
                  </div>
                  <ArrowRight
                    size={15}
                    className="shrink-0 text-[#b58d52] transition-transform group-hover:translate-x-0.5"
                  />
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-tertiary)]">
            <span className="inline-flex items-center gap-1.5 py-2">
              <ShieldCheck size={13} className="text-[var(--up)] shrink-0" />
              <span>{t('loginPrivateEncrypted')}</span>
            </span>
            <button
              type="button"
              onClick={() => toggleRole(role === 'investor' ? 'admin' : 'investor')}
              className="kh-squircle inline-flex min-h-[38px] items-center justify-center rounded-[8px] px-3 -mr-2.5 bg-transparent border-0 font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              {role === 'investor' ? t('adminLogin') : t('investorLogin')}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
