import { diffDaysUtc, type ProductNavPoint } from './finance';
import type { NavPoint, ProductV2 } from './schema';
import type { Lang } from '../i18n/dict';
import { tr } from '../i18n/localize';

export type DemoBenchmarkMode = 'nineGridEqual' | 'hs300' | 'categoryPeer';

export interface ResolvedDemoBenchmark {
  mode: DemoBenchmarkMode;
  label: string;
  detail: string;
  data: NavPoint[];
  exactOnly: boolean;
}

export interface DemoAnnualPhase {
  id: string;
  year: string;
  label: string;
  labelHant: string;
  labelEn: string;
  /** 区间首个实际展示交易日（如 2025-01-02） */
  firstDisplayDate: string;
  /** 区间末位交易日（如 2025-12-31） */
  endDate: string;
  /** 包含上年末收盘基准点的序列（保证跨年复利连乘精确等于全周期收益） */
  navPoints: ProductNavPoint[];
  /** 仅含本年度交易日的明细序列（用于每日净值明细表展示） */
  ledgerPoints: ProductNavPoint[];
}

export interface DemoQuantMetrics {
  spanDays: number;
  tradingDays: number;
  startDate: string | null;
  endDate: string | null;
  startValue: number;
  endValue: number;
  periodReturn: number;
  benchReturn: number | null;
  excessReturn: number | null;
  maxDrawdown: number;
  annualizedReturn: number | null;
  annualizedVolatility: number | null;
  sharpeRatio: number | null;
  calmarRatio: number | null;
  winRate: number | null;
  upDays: number;
  downDays: number;
  bestDay: { date: string; ret: number } | null;
  worstDay: { date: string; ret: number } | null;
}

const DEMO_ASSET_META: Record<
  string,
  {
    group: 'equity' | 'bond' | 'alt';
    sleeve: { zh: string; hant: string; en: string };
    indexCode: string;
    description: { zh: string; hant: string; en: string };
  }
> = {
  'NINE-01': {
    group: 'equity',
    sleeve: { zh: '权益 · 境内', hant: '權益 · 境內', en: 'Equities · Domestic' },
    indexCode: 'sh000300',
    description: {
      zh: '追踪沪深 300 指数（sh000300）日线收盘价，覆盖 A 股核心大盘蓝筹。自 2024-01-02 按 ¥100,000 归一化建仓，作为九宫格境内权益底仓与全组合主交易日历基准。',
      hant: '追蹤滬深 300 指數（sh000300）日線收盤價，涵蓋 A 股核心大盤藍籌。自 2024-01-02 按 ¥100,000 歸一化建倉，作為九宮格境內權益底倉與全組合主交易日曆基準。',
      en: 'Tracks CSI 300 (sh000300) daily closes covering China A-share large caps. Normalized to ¥100,000 on 2024-01-02 and serves as the domestic equity sleeve and master trading calendar.',
    },
  },
  'NINE-02': {
    group: 'equity',
    sleeve: { zh: '权益 · 跨境', hant: '權益 · 跨境', en: 'Equities · Cross-Border' },
    indexCode: 'HSI',
    description: {
      zh: '追踪恒生指数（HSI）日线收盘价，代表香港离岸中国资产与金融科技龙头。按沪深 300 交易日对齐，港股休市日沿用前一交易日收盘价。',
      hant: '追蹤恒生指數（HSI）日線收盤價，代表香港離岸中國資產與金融科技龍頭。按滬深 300 交易日對齊，港股休市日沿用前一交易日收盤價。',
      en: 'Tracks Hang Seng Index (HSI) daily closes for offshore Hong Kong equities. Aligned to the CSI 300 calendar with prior-close forward fill on HK holidays.',
    },
  },
  'NINE-03': {
    group: 'equity',
    sleeve: { zh: '权益 · 全球', hant: '權益 · 全球', en: 'Equities · Global' },
    indexCode: '.INX',
    description: {
      zh: '追踪标普 500 指数（.INX）日线收盘价，代表美国大盘核心权益资产。按沪深 300 交易日对齐，美股休市或时差未收盘日沿用最近可得收盘价。',
      hant: '追蹤標普 500 指數（.INX）日線收盤價，代表美國大盤核心權益資產。按滬深 300 交易日對齊，美股休市或時差未收盤日沿用最近可得收盤價。',
      en: 'Tracks S&P 500 (.INX) daily closes for core US large-cap equities. Aligned to the CSI 300 calendar with forward-fill across US holidays and timezone offsets.',
    },
  },
  'NINE-04': {
    group: 'bond',
    sleeve: { zh: '债券 · 境内', hant: '債券 · 境內', en: 'Bonds · Domestic' },
    indexCode: 'sh000012',
    description: {
      zh: '追踪上证国债指数（sh000012）日线收盘价，反映境内利率债稳健收益与久期防御特征，在权益大幅波动期提供低波动压舱石。',
      hant: '追蹤上證國債指數（sh000012）日線收盤價，反映境內利率債穩健收益與久期防禦特徵，在權益大幅波動期提供低波動壓艙石。',
      en: 'Tracks SSE Treasury Bond Index (sh000012) daily closes, representing onshore sovereign rates for low-volatility ballast during equity drawdowns.',
    },
  },
  'NINE-05': {
    group: 'bond',
    sleeve: { zh: '债券 · 跨境', hant: '債券 · 跨境', en: 'Bonds · Cross-Border' },
    indexCode: 'sh000832',
    description: {
      zh: '追踪中证转债指数（sh000832）日线收盘价，兼具债底保护与正股看涨期权弹性，连接固定收益与境内权益风格。',
      hant: '追蹤中證轉債指數（sh000832）日線收盤價，兼具債底保護與正股看漲期權彈性，連接固定收益與境內權益風格。',
      en: 'Tracks CSI Convertible Bond Index (sh000832) daily closes, combining bond-floor protection with equity upside convexity.',
    },
  },
  'NINE-06': {
    group: 'bond',
    sleeve: { zh: '债券 · 全球', hant: '債券 · 全球', en: 'Bonds · Global' },
    indexCode: 'IEF',
    description: {
      zh: '追踪 iShares 7-10 年美国国债 ETF（IEF）日线收盘价，刻画中长端美债利率走势与全球避险资产定价。',
      hant: '追蹤 iShares 7-10 年美國國債 ETF（IEF）日線收盤價，刻畫中長端美債利率走勢與全球避險資產定價。',
      en: 'Tracks iShares 7-10 Year Treasury Bond ETF (IEF) daily closes, capturing intermediate US Treasury duration and global safe-haven pricing.',
    },
  },
  'NINE-07': {
    group: 'alt',
    sleeve: { zh: '另类 · 境内', hant: '另類 · 境內', en: 'Alternatives · Gold' },
    indexCode: 'GC',
    description: {
      zh: '追踪 COMEX 黄金主连期货（GC）日线收盘价，对冲实际利率下行、地缘风险与信用扩张，是九宫格组合的核心抗通胀与避险资产。',
      hant: '追蹤 COMEX 黃金主連期貨（GC）日線收盤價，對沖實際利率下行、地緣風險與信用擴張，是九宮格組合的核心抗通脹與避險資產。',
      en: 'Tracks COMEX Gold futures (GC) daily closes, hedging real-rate declines, geopolitical risk, and monetary expansion across the 9-box portfolio.',
    },
  },
  'NINE-08': {
    group: 'alt',
    sleeve: { zh: '另类 · 跨境', hant: '另類 · 跨境', en: 'Alternatives · Energy' },
    indexCode: 'CL',
    description: {
      zh: '追踪 NYMEX WTI 原油主连期货（CL）日线收盘价，反映全球工业需求周期与能源供给冲击，与股债资产具备低相关性。',
      hant: '追蹤 NYMEX WTI 原油主連期貨（CL）日線收盤價，反映全球工業需求週期與能源供給衝擊，與股債資產具備低相關性。',
      en: 'Tracks NYMEX WTI Crude Oil futures (CL) daily closes, capturing global energy supply-demand cycles with low correlation to stocks and bonds.',
    },
  },
  'NINE-09': {
    group: 'alt',
    sleeve: { zh: '另类 · 全球', hant: '另類 · 全球', en: 'Alternatives · Global' },
    indexCode: 'RWO',
    description: {
      zh: '追踪 SPDR 发达市场房地产信托 ETF（RWO）日线收盘价，覆盖全球上市不动产与租金现金流资产。',
      hant: '追蹤 SPDR 發達市場房地產信託 ETF（RWO）日線收盤價，涵蓋全球上市不動產與租金現金流資產。',
      en: 'Tracks SPDR Dow Jones Global Real Estate ETF (RWO) daily closes, providing exposure to developed-market listed real estate.',
    },
  },
};

export function getDemoAssetMeta(productId: string, lang: Lang) {
  const m = DEMO_ASSET_META[productId];
  if (!m) {
    return {
      group: 'equity' as const,
      sleeve: tr(lang, '九宫格模拟资产', '九宮格模擬資產', '9-Box Sample Asset'),
      indexCode: '',
      description: '',
    };
  }
  return {
    group: m.group,
    sleeve: lang === 'en' ? m.sleeve.en : lang === 'zh-hant' ? m.sleeve.hant : m.sleeve.zh,
    indexCode: m.indexCode,
    description:
      lang === 'en' ? m.description.en : lang === 'zh-hant' ? m.description.hant : m.description.zh,
  };
}

export function getAvailableDemoBenchmarks(
  productId: string,
  lang: Lang
): Array<{ mode: DemoBenchmarkMode; label: string }> {
  const group = DEMO_ASSET_META[productId]?.group ?? 'equity';
  const peerLabel =
    group === 'equity'
      ? tr(lang, '权益类均值', '權益類均值', 'Equities Avg')
      : group === 'bond'
        ? tr(lang, '债券类均值', '債券類均值', 'Bonds Avg')
        : tr(lang, '另类均值', '另類均值', 'Alternatives Avg');

  const opts: Array<{ mode: DemoBenchmarkMode; label: string }> = [
    {
      mode: 'nineGridEqual',
      label: tr(lang, '九宫格等权组合', '九宮格等權組合', '9-Box Equal-Weight'),
    },
  ];
  if (productId !== 'NINE-01') {
    opts.push({
      mode: 'hs300',
      label: tr(lang, '沪深 300', '滬深 300', 'CSI 300'),
    });
  }
  opts.push({
    mode: 'categoryPeer',
    label: peerLabel,
  });
  return opts;
}

/** 将一组演示资产按日期合成等权归一化净值序列（起点 = 1.0000） */
export function buildEqualWeightSeries(groupProducts: ProductV2[]): NavPoint[] {
  const sumByDate = new Map<string, { sum: number; count: number }>();
  for (const prod of groupProducts) {
    const vh = prod.valueHistory || [];
    if (vh.length === 0) continue;
    const base = vh[0].value > 0 ? vh[0].value : 100_000;
    for (const pt of vh) {
      if (!pt.date || pt.value <= 0) continue;
      const cur = sumByDate.get(pt.date) || { sum: 0, count: 0 };
      cur.sum += pt.value / base;
      cur.count += 1;
      sumByDate.set(pt.date, cur);
    }
  }
  return Array.from(sumByDate.entries())
    .filter(([, v]) => v.count > 0)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, v]) => ({
      date,
      value: Number((v.sum / v.count).toFixed(6)),
    }));
}

export function resolveDemoBenchmark(
  product: ProductV2,
  allProducts: ProductV2[],
  requestedMode: DemoBenchmarkMode,
  lang: Lang
): ResolvedDemoBenchmark {
  const demoProducts = allProducts.filter((p) => p.demo && p.valueHistory.length > 0);
  const mode: DemoBenchmarkMode =
    requestedMode === 'hs300' && product.id === 'NINE-01' ? 'nineGridEqual' : requestedMode;

  if (mode === 'hs300') {
    const hs300 = demoProducts.find((p) => p.id === 'NINE-01');
    return {
      mode,
      label: tr(lang, '沪深 300', '滬深 300', 'CSI 300'),
      detail: tr(
        lang,
        'A 股核心大盘指数基准（沪深 300，sh000300）',
        'A 股核心大盤指數基準（滬深 300，sh000300）',
        'China A-share large-cap core benchmark (CSI 300, sh000300)'
      ),
      data: hs300 ? hs300.valueHistory : [],
      exactOnly: false,
    };
  }

  if (mode === 'categoryPeer') {
    const group = DEMO_ASSET_META[product.id]?.group ?? 'equity';
    const peerIds = Object.entries(DEMO_ASSET_META)
      .filter(([, meta]) => meta.group === group)
      .map(([id]) => id);
    const peerProducts = demoProducts.filter((p) => peerIds.includes(p.id));
    const label =
      group === 'equity'
        ? tr(lang, '权益类均值', '權益類均值', 'Equities Avg')
        : group === 'bond'
          ? tr(lang, '债券类均值', '債券類均值', 'Bonds Avg')
          : tr(lang, '另类均值', '另類均值', 'Alternatives Avg');
    const detail =
      group === 'equity'
        ? tr(
            lang,
            '权益三格等权均值（A股沪深300 + 港股恒生 + 美股标普500）',
            '權益三格等權均值（A股滬深300 + 港股恒生 + 美股標普500）',
            'Equal-weight average of 3 equity sleeves (CSI 300 + Hang Seng + S&P 500)'
          )
        : group === 'bond'
          ? tr(
              lang,
              '债券三格等权均值（上证国债 + 中证转债 + IEF 7-10年美债）',
              '債券三格等權均值（上證國債 + 中證轉債 + IEF 7-10年美債）',
              'Equal-weight average of 3 bond sleeves (SSE Treasury + CSI Conv. + IEF UST)'
            )
          : tr(
              lang,
              '另类三格等权均值（COMEX黄金 + NYMEX原油 + RWO发达市场REITs）',
              '另類三格等權均值（COMEX黃金 + NYMEX原油 + RWO發達市場REITs）',
              'Equal-weight average of 3 alternative sleeves (COMEX Gold + WTI Oil + RWO REITs)'
            );
    return {
      mode,
      label,
      detail,
      data: buildEqualWeightSeries(peerProducts),
      exactOnly: false,
    };
  }

  return {
    mode: 'nineGridEqual',
    label: tr(lang, '九宫格等权组合', '九宮格等權組合', '9-Box Equal-Weight'),
    detail: tr(
      lang,
      '9 类资产等权配置均值（A股/港股/美股/中债/转债/美债/黄金/原油/REITs 各占 1/9）',
      '9 類資產等權配置均值（A股/港股/美股/中債/轉債/美債/黃金/原油/REITs 各佔 1/9）',
      'Equal-weight average across all 9 global asset sleeves (1/9 weight each)'
    ),
    data: buildEqualWeightSeries(demoProducts),
    exactOnly: false,
  };
}

/** 根据净值序列自动拆分自然年度阶段（含上年末基准点，保证各年复利连乘等于全周期） */
export function deriveDemoAnnualPhases(navSeries: ProductNavPoint[]): DemoAnnualPhase[] {
  if (navSeries.length === 0) return [];
  const sorted = [...navSeries].sort((a, b) => a.date.localeCompare(b.date));
  const years = Array.from(new Set(sorted.map((pt) => pt.date.slice(0, 4)))).sort();

  return years.map((year) => {
    const yearPts = sorted.filter((pt) => pt.date.startsWith(`${year}-`));
    const prevAnchor = [...sorted].reverse().find((pt) => pt.date < `${year}-01-01`) || null;
    const navPoints = prevAnchor ? [prevAnchor, ...yearPts] : yearPts;
    return {
      id: `year-${year}`,
      year,
      label: `${year} 年度`,
      labelHant: `${year} 年度`,
      labelEn: `FY ${year}`,
      firstDisplayDate: yearPts[0]?.date || '',
      endDate: yearPts[yearPts.length - 1]?.date || '',
      navPoints,
      ledgerPoints: yearPts,
    };
  });
}

function lookupBenchmarkOnOrBefore(
  sortedBench: NavPoint[],
  exactMap: Map<string, number>,
  date: string,
  exactOnly: boolean
): number | null {
  if (sortedBench.length === 0) return null;
  if (exactOnly) return exactMap.get(date) ?? null;
  if (date < sortedBench[0].date) return null;
  let val: number | null = null;
  for (const b of sortedBench) {
    if (b.date > date) break;
    val = b.value;
  }
  return val;
}

/** 计算单资产在指定区间内的完整量化绩效（区间收益、基准超额、CAGR、年化波动、夏普、最大回撤、日胜率与单日极值） */
export function computeDemoQuantMetrics(
  navPoints: Array<{ date: string; value: number; displayNav: number }>,
  benchSeries: NavPoint[],
  exactOnly = false
): DemoQuantMetrics {
  if (navPoints.length === 0) {
    return {
      spanDays: 0,
      tradingDays: 0,
      startDate: null,
      endDate: null,
      startValue: 0,
      endValue: 0,
      periodReturn: 0,
      benchReturn: null,
      excessReturn: null,
      maxDrawdown: 0,
      annualizedReturn: null,
      annualizedVolatility: null,
      sharpeRatio: null,
      calmarRatio: null,
      winRate: null,
      upDays: 0,
      downDays: 0,
      bestDay: null,
      worstDay: null,
    };
  }

  const first = navPoints[0];
  const last = navPoints[navPoints.length - 1];
  const spanDays = Math.max(0, diffDaysUtc(first.date, last.date));
  const startValue = first.value;
  const endValue = last.value;
  const periodReturn = first.displayNav > 0 ? last.displayNav / first.displayNav - 1 : 0;

  let peak = 0;
  let maxDrawdown = 0;
  for (const pt of navPoints) {
    if (pt.displayNav > peak) peak = pt.displayNav;
    if (peak > 0) {
      const dd = (peak - pt.displayNav) / peak;
      if (dd > maxDrawdown) maxDrawdown = dd;
    }
  }

  const dailyRets: number[] = [];
  let upDays = 0;
  let downDays = 0;
  let bestDay: { date: string; ret: number } | null = null;
  let worstDay: { date: string; ret: number } | null = null;

  for (let i = 1; i < navPoints.length; i++) {
    const prev = navPoints[i - 1].displayNav;
    const cur = navPoints[i].displayNav;
    if (prev <= 0 || cur <= 0) continue;
    const r = cur / prev - 1;
    if (!Number.isFinite(r)) continue;
    dailyRets.push(r);
    if (r > 1e-9) upDays++;
    else if (r < -1e-9) downDays++;
    if (!bestDay || r > bestDay.ret) bestDay = { date: navPoints[i].date, ret: r };
    if (!worstDay || r < worstDay.ret) worstDay = { date: navPoints[i].date, ret: r };
  }

  const annualizedReturn =
    spanDays >= 30 && first.displayNav > 0 && last.displayNav > 0
      ? Math.pow(last.displayNav / first.displayNav, 365 / spanDays) - 1
      : null;

  let annualizedVolatility: number | null = null;
  if (dailyRets.length >= 5) {
    const mean = dailyRets.reduce((s, r) => s + r, 0) / dailyRets.length;
    const variance =
      dailyRets.reduce((s, r) => s + (r - mean) * (r - mean), 0) / (dailyRets.length - 1);
    const vol = Math.sqrt(Math.max(0, variance)) * Math.sqrt(252);
    if (Number.isFinite(vol) && vol > 0) {
      annualizedVolatility = vol;
    }
  }

  const riskFreeRate = 0.02;
  const sharpeRatio =
    annualizedReturn != null && annualizedVolatility != null && annualizedVolatility > 1e-6
      ? (annualizedReturn - riskFreeRate) / annualizedVolatility
      : null;

  const calmarRatio =
    annualizedReturn != null && maxDrawdown > 1e-4 ? annualizedReturn / maxDrawdown : null;

  const activeMoveDays = upDays + downDays;
  const winRate = activeMoveDays > 0 ? upDays / activeMoveDays : null;

  let benchReturn: number | null = null;
  let excessReturn: number | null = null;
  if (benchSeries.length > 0) {
    const sortedBench = [...benchSeries].sort((a, b) => a.date.localeCompare(b.date));
    const exactMap = new Map(sortedBench.map((b) => [b.date, b.value]));
    let bStart: number | null = null;
    let bEnd: number | null = null;
    for (const pt of navPoints) {
      const bv = lookupBenchmarkOnOrBefore(sortedBench, exactMap, pt.date, exactOnly);
      if (bv != null && bv > 0) {
        if (bStart == null) bStart = bv;
        bEnd = bv;
      }
    }
    if (bStart != null && bEnd != null && bStart > 0) {
      benchReturn = bEnd / bStart - 1;
      excessReturn = periodReturn - benchReturn;
    }
  }

  return {
    spanDays,
    tradingDays: Math.max(1, dailyRets.length),
    startDate: first.date,
    endDate: last.date,
    startValue,
    endValue,
    periodReturn: Number.isFinite(periodReturn) ? periodReturn : 0,
    benchReturn: benchReturn != null && Number.isFinite(benchReturn) ? benchReturn : null,
    excessReturn: excessReturn != null && Number.isFinite(excessReturn) ? excessReturn : null,
    maxDrawdown: Number.isFinite(maxDrawdown) ? maxDrawdown : 0,
    annualizedReturn:
      annualizedReturn != null && Number.isFinite(annualizedReturn) ? annualizedReturn : null,
    annualizedVolatility:
      annualizedVolatility != null && Number.isFinite(annualizedVolatility)
        ? annualizedVolatility
        : null,
    sharpeRatio: sharpeRatio != null && Number.isFinite(sharpeRatio) ? sharpeRatio : null,
    calmarRatio: calmarRatio != null && Number.isFinite(calmarRatio) ? calmarRatio : null,
    winRate: winRate != null && Number.isFinite(winRate) ? winRate : null,
    upDays,
    downDays,
    bestDay,
    worstDay,
  };
}
