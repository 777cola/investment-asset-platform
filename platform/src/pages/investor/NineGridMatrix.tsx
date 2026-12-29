import { ArrowUpRight } from 'lucide-react';
import type { I18nKey, Lang } from '../../i18n/dict';
import type { InvestorAnalytics } from '../../core/finance';
import { fmtCurrencyCompact, fmtNav, fmtSignedPct } from '../../core/finance';
import { tr } from '../../i18n/localize';

const NINE_LABELS: Record<string, { hant: string; en: string; bHant: string; bEn: string }> = {
  A股: { hant: 'A股', en: 'A-Shares', bHant: '滬深300', bEn: 'CSI 300' },
  港股: { hant: '港股', en: 'Hong Kong', bHant: '恒生指數', bEn: 'Hang Seng' },
  美股: { hant: '美股', en: 'US Equities', bHant: '標普500', bEn: 'S&P 500' },
  中国债券: { hant: '中國債券', en: 'China Bonds', bHant: '上證國債指數', bEn: 'SSE Treasury' },
  可转债: { hant: '可轉債', en: 'Convertibles', bHant: '中證轉債', bEn: 'CSI Conv. Bond' },
  美元债: { hant: '美元債', en: 'USD Bonds', bHant: 'IEF 7-10年美債', bEn: 'IEF 7-10Y UST' },
  黄金: { hant: '黃金', en: 'Gold', bHant: 'COMEX 黃金', bEn: 'COMEX Gold' },
  原油: { hant: '原油', en: 'Crude Oil', bHant: 'NYMEX WTI', bEn: 'NYMEX WTI' },
  REITs: { hant: 'REITs', en: 'REITs', bHant: 'RWO 發達市場REITs', bEn: 'RWO Dev. REITs' },
};

const ROWS: Array<{ rowKey: I18nKey; names: [string, string, string] }> = [
  { rowKey: 'nineRowDomestic', names: ['A股', '中国债券', '黄金'] },
  { rowKey: 'nineRowCross', names: ['港股', '可转债', '原油'] },
  { rowKey: 'nineRowGlobal', names: ['美股', '美元债', 'REITs'] },
];

const COL_STRIPE = ['var(--brand)', '#0e7490', 'var(--orange-500)'];

interface NineGridMatrixProps {
  analytics: InvestorAnalytics;
  lang: Lang;
  t: (key: I18nKey) => string;
  onInspectProduct?: (productId: string) => void;
}

export function NineGridMatrix({
  analytics,
  lang,
  t,
  onInspectProduct,
}: NineGridMatrixProps) {
  const byName = new Map(analytics.positions.map((p) => [p.productName, p]));

  const locName = (name: string) => {
    const m = NINE_LABELS[name];
    if (!m || lang === 'zh') return name;
    return lang === 'en' ? m.en : m.hant;
  };
  const locBench = (name: string, fallback: string) => {
    const m = NINE_LABELS[name];
    if (!m || lang === 'zh') return fallback;
    return lang === 'en' ? m.bEn : m.bHant;
  };

  const colKeys: I18nKey[] = ['nineColEquity', 'nineColBond', 'nineColAlt'];

  return (
    <section className="kh-card p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="kh-section-title">{t('nineGridTitle')}</h2>
          <p className="kh-section-sub">{t('nineGridSubtitle')}</p>
        </div>
        <div className="text-right">
          <div className="kh-label">{t('nineGridPortfolio')}</div>
          <div
            className="num mt-0.5 text-xl font-extrabold tracking-tight"
            style={{ color: analytics.returnRate >= 0 ? 'var(--up)' : 'var(--down)' }}
          >
            {fmtSignedPct(analytics.returnRate)}
          </div>
        </div>
      </div>

      {/* 桌面端与平板：标准 3×3 九宫格矩阵（英文行标签自适应加宽至 88px 防溢出） */}
      <div className="hidden sm:block overflow-x-auto">
        <div
          className={`grid gap-3 ${
            lang === 'en'
              ? 'min-w-[600px] grid-cols-[88px_repeat(3,minmax(0,1fr))]'
              : 'min-w-[540px] grid-cols-[56px_repeat(3,minmax(0,1fr))]'
          }`}
        >
          <div />
          {colKeys.map((ck, colIdx) => (
            <div
              key={ck}
              className="flex items-center justify-center gap-1.5 pb-1 text-xs font-semibold text-[var(--text-secondary)]"
            >
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ background: COL_STRIPE[colIdx] }}
              />
              <span>{t(ck)}</span>
            </div>
          ))}

          {ROWS.map((row) => (
            <div key={row.rowKey} className="contents">
              <div className="flex items-center justify-center px-1 text-center text-xs font-semibold leading-tight text-[var(--text-tertiary)]">
                {t(row.rowKey)}
              </div>
              {row.names.map((name, colIdx) => {
                const pos = byName.get(name);
                const ret = pos?.returnRate ?? 0;
                const alphaVsPort = ret - analytics.returnRate;
                const clickable = Boolean(onInspectProduct && pos?.productId);
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={
                      clickable && pos ? () => onInspectProduct?.(pos.productId) : undefined
                    }
                    className={`kh-squircle group flex min-w-0 flex-col justify-between rounded-[11px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-left transition-all ${
                      clickable
                        ? 'cursor-pointer hover:border-[var(--brand-border)] hover:bg-[var(--surface-hover)]'
                        : 'cursor-default'
                    }`}
                    style={{ borderTopWidth: '2px', borderTopColor: COL_STRIPE[colIdx] }}
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-[0.86rem] font-bold text-[var(--text-primary)] leading-tight group-hover:text-[var(--brand)] transition-colors">
                          <span className="break-words">{locName(name)}</span>
                          {clickable && (
                            <ArrowUpRight
                              size={12}
                              className="shrink-0 opacity-45 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
                            />
                          )}
                        </div>
                        <div className="mt-0.5 text-[0.7rem] leading-snug text-[var(--text-tertiary)] break-words">
                          {locBench(name, pos?.platform || '')}
                        </div>
                      </div>
                      <span className="num shrink-0 text-[0.72rem] font-medium text-[var(--text-tertiary)]">
                        {fmtNav(pos?.latestUnitNav ?? 1)}
                      </span>
                    </div>

                    <div className="mt-3.5 flex flex-wrap items-end justify-between gap-x-2 gap-y-1 border-t border-[var(--border-subtle)] pt-2.5">
                      <div className="min-w-0">
                        <div className="num text-[0.86rem] font-bold text-[var(--text-primary)]">
                          {fmtCurrencyCompact(pos?.marketValue ?? 0, lang)}
                        </div>
                        <div
                          className="num mt-0.5 text-[0.66rem] font-medium"
                          style={{
                            color: alphaVsPort >= 0 ? 'var(--up)' : 'var(--text-tertiary)',
                          }}
                        >
                          {tr(lang, '超额', '超額', 'Alpha')} {fmtSignedPct(alphaVsPort)}
                        </div>
                      </div>
                      <span
                        className="num text-xs font-bold shrink-0"
                        style={{ color: ret >= 0 ? 'var(--up)' : 'var(--down)' }}
                      >
                        {fmtSignedPct(ret)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* 移动端（<640px）：按地域分组纵向展示，零横向溢出且全部资产完整可见 */}
      <div className="flex flex-col gap-4 sm:hidden">
        {ROWS.map((row) => (
          <div key={row.rowKey} className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--text-tertiary)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)]" />
              <span>{t(row.rowKey)}</span>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {row.names.map((name, colIdx) => {
                const pos = byName.get(name);
                const ret = pos?.returnRate ?? 0;
                const alphaVsPort = ret - analytics.returnRate;
                const clickable = Boolean(onInspectProduct && pos?.productId);
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={
                      clickable && pos ? () => onInspectProduct?.(pos.productId) : undefined
                    }
                    className={`kh-squircle group flex w-full items-center justify-between gap-3 rounded-[11px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-3 text-left transition-all ${
                      clickable
                        ? 'cursor-pointer hover:border-[var(--brand-border)] hover:bg-[var(--surface-hover)]'
                        : 'cursor-default'
                    }`}
                    style={{ borderLeftWidth: '3px', borderLeftColor: COL_STRIPE[colIdx] }}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[0.86rem] font-bold text-[var(--text-primary)] leading-tight group-hover:text-[var(--brand)]">
                          {locName(name)}
                        </span>
                        <span className="rounded-[5px] bg-[var(--surface-3)] px-1.5 py-0.5 text-[0.64rem] font-semibold text-[var(--text-secondary)]">
                          {t(colKeys[colIdx])}
                        </span>
                        {clickable && (
                          <ArrowUpRight size={12} className="shrink-0 text-[var(--text-tertiary)]" />
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.7rem] text-[var(--text-tertiary)]">
                        <span>{locBench(name, pos?.platform || '')}</span>
                        <span>·</span>
                        <span className="num">NAV {fmtNav(pos?.latestUnitNav ?? 1)}</span>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <div className="num text-[0.88rem] font-bold text-[var(--text-primary)]">
                        {fmtCurrencyCompact(pos?.marketValue ?? 0, lang)}
                      </div>
                      <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[0.7rem]">
                        <span
                          className="num font-bold"
                          style={{ color: ret >= 0 ? 'var(--up)' : 'var(--down)' }}
                        >
                          {fmtSignedPct(ret)}
                        </span>
                        <span
                          className="num font-medium"
                          style={{
                            color: alphaVsPort >= 0 ? 'var(--up)' : 'var(--text-tertiary)',
                          }}
                        >
                          ({tr(lang, '超额', '超額', 'α')} {fmtSignedPct(alphaVsPort)})
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <p className="mt-4 text-xs text-[var(--text-tertiary)]">
        {t('nineGridFoot')}
        {onInspectProduct
          ? tr(
              lang,
              ' · 点击任意资产卡片可查看历史净值、超额收益与分年度详情',
              ' · 點擊任意資產卡片可檢視歷史淨值、超額收益與分年度詳情',
              ' · Click any asset card to inspect historical NAV, alpha, and annual breakdown'
            )
          : ''}
      </p>
    </section>
  );
}
