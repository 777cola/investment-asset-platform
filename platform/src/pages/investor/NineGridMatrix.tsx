import type { I18nKey, Lang } from '../../i18n/dict';
import type { InvestorAnalytics } from '../../core/finance';
import { fmtCurrencyCompact, fmtNav, fmtSignedPct } from '../../core/finance';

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
}

export function NineGridMatrix({ analytics, lang, t }: NineGridMatrixProps) {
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

      <div className="overflow-x-auto">
        <div className="grid min-w-[540px] grid-cols-[56px_repeat(3,minmax(0,1fr))] gap-3">
          <div />
          {colKeys.map((ck, colIdx) => (
            <div
              key={ck}
              className="flex items-center justify-center gap-1.5 pb-1 text-xs font-semibold text-[var(--text-secondary)]"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: COL_STRIPE[colIdx] }}
              />
              <span>{t(ck)}</span>
            </div>
          ))}

          {ROWS.map((row) => (
            <div key={row.rowKey} className="contents">
              <div className="flex items-center justify-center text-xs font-semibold text-[var(--text-tertiary)]">
                {t(row.rowKey)}
              </div>
              {row.names.map((name, colIdx) => {
                const pos = byName.get(name);
                const ret = pos?.returnRate ?? 0;
                return (
                  <div
                    key={name}
                    className="kh-squircle flex flex-col justify-between rounded-[11px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5 transition-colors hover:bg-[var(--surface-hover)]"
                    style={{ borderTopWidth: '2px', borderTopColor: COL_STRIPE[colIdx] }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[0.88rem] font-bold text-[var(--text-primary)] leading-tight">
                          {locName(name)}
                        </div>
                        <div className="mt-0.5 text-[0.7rem] text-[var(--text-tertiary)]">
                          {locBench(name, pos?.platform || '')}
                        </div>
                      </div>
                      <span className="num text-[0.72rem] font-medium text-[var(--text-tertiary)]">
                        {fmtNav(pos?.latestUnitNav ?? 1)}
                      </span>
                    </div>

                    <div className="mt-3.5 flex items-baseline justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                      <span className="num text-[0.88rem] font-bold text-[var(--text-primary)]">
                        {fmtCurrencyCompact(pos?.marketValue ?? 0, lang)}
                      </span>
                      <span
                        className="num text-xs font-bold"
                        style={{ color: ret >= 0 ? 'var(--up)' : 'var(--down)' }}
                      >
                        {fmtSignedPct(ret)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <p className="mt-4 text-xs text-[var(--text-tertiary)]">{t('nineGridFoot')}</p>
    </section>
  );
}
