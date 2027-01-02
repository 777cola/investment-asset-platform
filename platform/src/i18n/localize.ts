import type { Lang } from './dict';

const PRODUCT_NAME_MAP: Record<string, { hant: string; en: string }> = {
  大宗商品期货: { hant: '大宗商品期貨', en: 'Commodity Futures' },
  宽基期货: { hant: '寬基期貨', en: 'Index Futures' },
  现金备用金: { hant: '現金備用金', en: 'Cash Reserve' },
  基金: { hant: '基金', en: 'Mutual Funds' },
  股票: { hant: '股票', en: 'Equities' },
  A股: { hant: 'A股', en: 'A-Shares' },
  港股: { hant: '港股', en: 'Hong Kong Equities' },
  美股: { hant: '美股', en: 'US Equities' },
  中国债券: { hant: '中國債券', en: 'China Bonds' },
  可转债: { hant: '可轉債', en: 'Convertible Bonds' },
  美元债: { hant: '美元債', en: 'USD Bonds' },
  黄金: { hant: '黃金', en: 'Gold' },
  原油: { hant: '原油', en: 'Crude Oil' },
  REITs: { hant: 'REITs', en: 'REITs' },
};

const PLATFORM_MAP: Record<string, { hant: string; en: string }> = {
  中信期货: { hant: '中信期貨', en: 'CITIC Futures' },
  中泰期货: { hant: '中泰期貨', en: 'Zhongtai Futures' },
  招商银行: { hant: '招商銀行', en: 'CMB' },
  东方财富: { hant: '東方財富', en: 'East Money' },
  银行账户: { hant: '銀行帳戶', en: 'Bank Account' },
  银行转账: { hant: '銀行轉帳', en: 'Bank Transfer' },
  银行转帐: { hant: '銀行轉帳', en: 'Bank Transfer' },
  平安银行: { hant: '平安銀行', en: 'Ping An Bank' },
  微信: { hant: '微信', en: 'WeChat Pay' },
  沪深300: { hant: '滬深300', en: 'CSI 300' },
  恒生指数: { hant: '恒生指數', en: 'Hang Seng' },
  标普500: { hant: '標普500', en: 'S&P 500' },
  上证国债指数: { hant: '上證國債指數', en: 'SSE Treasury' },
  中证转债: { hant: '中證轉債', en: 'CSI Conv. Bond' },
  'IEF 7-10年美债': { hant: 'IEF 7-10年美債', en: 'IEF 7-10Y UST' },
  'COMEX 黄金': { hant: 'COMEX 黃金', en: 'COMEX Gold' },
  'NYMEX WTI': { hant: 'NYMEX WTI', en: 'NYMEX WTI' },
  'RWO 发达市场REITs': { hant: 'RWO 發達市場REITs', en: 'RWO Dev. REITs' },
};

const SHORT_PLATFORM_MAP: Record<string, { zh: string; hant: string; en: string }> = {
  中信期货: { zh: '中信', hant: '中信', en: 'CITIC' },
  中泰期货: { zh: '中泰', hant: '中泰', en: 'Zhongtai' },
  招商银行: { zh: '招行', hant: '招行', en: 'CMB' },
  东方财富: { zh: '东财', hant: '東財', en: 'East Money' },
  银行账户: { zh: '现金备用', hant: '現金備用', en: 'Cash Reserve' },
};

const INVESTOR_NAME_MAP: Record<string, { hant: string; en: string }> = {
  妈妈: { hant: '媽媽', en: 'Mom' },
  爸爸: { hant: '爸爸', en: 'Dad' },
  奶奶: { hant: '奶奶', en: 'Grandma' },
  戚俊皓: { hant: '戚俊皓', en: 'Junhao Qi' },
  总览: { hant: '總覽', en: 'Master Overview' },
  演示: { hant: '演示', en: 'Sample Account' },
  平台管理员: { hant: '平台管理員', en: 'Administrator' },
  管理员: { hant: '管理員', en: 'Admin' },
};

const MANAGER_NAME_MAP: Record<string, { hant: string; en: string }> = {
  黄斐斐: { hant: '黃斐斐', en: 'Feifei Huang' },
};

const PRODUCT_NOTE_BY_ID: Record<string, { hant: string; en: string }> = {
  'P-ZHONGTAI-INDEX': {
    hant: '中泰期貨寬基策略（9月18日起第二階段主做中證1000 + 滬金，對比基準：70%中證1000 + 30%滬金，承接原招商銀行基金清盤轉出 ¥42.10 萬及東方財富股票減倉轉出 ¥36.00 萬，合計承接舊策略轉投 ¥78.10 萬）',
    en: 'Zhongtai broad-based index futures (Phase 2 from Sep 18 focusing on CSI 1000 + SHFE Gold vs. 70% CSI 1000 + 30% Gold benchmark; funded by ¥421K liquidated from CMB Mutual Funds and ¥360K rotated from East Money Equities, totaling ¥781K).',
  },
  'NEW-1776613419305': {
    hant: '2026年11月27日完成清盤（11月29日完成最後 ¥7,000 尾款清算），原始本金 ¥500,000，9/21–11/29 分 6 筆累計贖回轉出 ¥421,000，已實現虧損 -¥79,000（-15.80%），收回資金已全部轉投中泰期貨 · 寬基期貨。',
    en: 'Fully liquidated on Nov 27, 2026 (final ¥7,000 settled Nov 29). Original principal ¥500,000; ¥421,000 redeemed across 6 tranches (Sep 21–Nov 29) with -¥79,000 (-15.80%) realized P&L; all proceeds rotated into Zhongtai Index Futures.',
  },
  'NEW-1776613390872': {
    hant: '策略已近乎封盤，基準投入 ¥500,000，9/29–11/20 分 4 筆累計轉出 ¥360,000 至中泰期貨 · 寬基期貨。按累計虧損 -¥100,000（-20.00%）口徑核定，截至 2026-12-25 帳戶剩餘尾倉現值 ¥40,000。',
    en: 'Winding down with residual tail only. Original principal ¥500,000; ¥360,000 transferred across 4 tranches (Sep 29–Nov 20) to Zhongtai Index Futures. At -¥100,000 (-20.00%) cumulative P&L, residual tail stands at ¥40,000 as of 2026-12-25.',
  },
  'NEW-1776613360355': {
    hant: '中信期貨大宗商品（三階段完整序列：階段一 50 萬 / 階段二 150 萬 / 階段三 43 萬保本五五分成；11/27 結算取出 10 萬含 5 萬分成、12/4 結算取出 2 萬含 1 萬分成；12/14 停止營運後操盤手按保本協議補款 3 萬至 ¥428,864.58；12/28 已結清並全額轉出至銀行現金備用金留存待機）。',
    en: 'CITIC Commodity Futures (full 3-phase ledger: Phase 1 ¥500K / Phase 2 ¥1.5M / Phase 3 ¥430K principal-protected 50/50 split; ¥120K extracted in Phase 3 with ¥60K split and ¥60K retained; ¥30K trader top-up applied after Dec 14 pause to ¥428,864.58; full ¥428,864.58 transferred out to Bank Cash Reserve on Dec 28).',
  },
  'P-CASH-RESERVE': {
    hant: '2026年12月28日由中信期貨 · 大宗商品期貨階段三結清轉入，合計 ¥428,864.58（含銀期轉出至銀行 ¥398,854.00、操盤手保本補款 ¥30,000.00 及帳戶結餘 ¥10.58），目前作為銀行現金備用金留存待機，不計入風險策略盈虧與回撤。',
    en: 'Transferred from CITIC Commodity Futures Phase 3 settlement on Dec 28, 2026, totaling ¥428,864.58 (¥398,854.00 bank-futures withdrawal, ¥30,000.00 trader principal guarantee top-up, and ¥10.58 residual). Held as standby bank cash reserve outside risk-strategy P&L and drawdown.',
  },
};

const PHASE_TERMS_BY_KEY: Record<
  string,
  {
    capitalStructure?: { hant: string; en: string };
    cooperationTerms?: { hant: string; en: string };
    statusNote?: { hant: string; en: string };
  }
> = {
  'P-ZHONGTAI-INDEX:phase2': {
    capitalStructure: {
      hant: '承接招商銀行基金清盤轉出 ¥421,000 + 東方財富股票減倉轉出 ¥360,000（合計 ¥781,000）及補充入金，總淨投入 ¥843,001',
      en: 'Funded by ¥421,000 from liquidated CMB Funds + ¥360,000 rotated from East Money Equities (¥781,000 total) plus supplemental deposits, totaling ¥843,001 net invested.',
    },
    cooperationTerms: {
      hant: '主做中證 1000 股指期貨與滬金，對標基準：70% 中證 1000 + 30% 滬金',
      en: 'Trades CSI 1000 index futures and SHFE Gold; benchmarked against 70% CSI 1000 + 30% SHFE Gold.',
    },
    statusNote: {
      hant: '目前主力在途運行策略，截至 2026-12-25 最新權益 ¥520,808.04。',
      en: 'Active core strategy; latest account equity ¥520,808.04 as of 2026-12-25.',
    },
  },
  'P-ZHONGTAI-INDEX:phase1': {
    capitalStructure: {
      hant: '小資金實盤試跑驗證（7/9 初始 ¥20,001，7/10 追加 ¥10,000，9/11 臨時追加並退出 ¥40,000）',
      en: 'Small-scale live pilot (¥20,001 initial on Jul 9, +¥10,000 on Jul 10, temporary ¥40,000 deposit/withdrawal on Sep 11).',
    },
    cooperationTerms: {
      hant: '策略實盤磨合與通道驗證階段',
      en: 'Live strategy calibration and execution channel verification phase.',
    },
    statusNote: {
      hant: '9/18 起正式承接基金與股票換倉資金，進入第二階段規模化運行。',
      en: 'Transitioned into scaled Phase 2 operations on Sep 18 after receiving rotated fund and equity capital.',
    },
  },
  'NEW-1776613360355:phase3': {
    capitalStructure: {
      hant: '我方自有本金 ¥427,213.98（約 43 萬）+ 操盤手保證金 ¥70,000（11/12 到帳）= 合計約 ¥50 萬運行資金',
      en: 'Owner principal ¥427,213.98 (~¥430K) + trader margin ¥70,000 (funded Nov 12) = ~¥500K total operating capital.',
    },
    cooperationTerms: {
      hant: '43 萬本金保本合作，盈利按五五分成結算（11/27 提取 10 萬分給操盤手 5 萬、我方留存 5 萬；12/4 提取 2 萬分給操盤手 1 萬、我方留存 1 萬）',
      en: 'Principal-protected on ¥430K with 50/50 profit split (Nov 27: ¥100K extracted, ¥50K split / ¥50K retained; Dec 4: ¥20K extracted, ¥10K split / ¥10K retained).',
    },
    statusNote: {
      hant: '12/14 權益回落至 ¥398,864.58 時停止營運，操盤手按保本協議補款 ¥30,000 回補至 ¥428,864.58（我方 43 萬本金無虧損，且淨賺 ¥60,000 留存分紅）。12/28 已全額轉出 ¥428,864.58 至銀行現金備用金留存待機，後續重啟合作須操盤手先行打入 ¥70,000 保證金。',
      en: 'Paused on Dec 14 when equity dipped to ¥398,864.58. Trader topped up ¥30,000 under the guarantee to restore ¥428,864.58 (zero principal loss + ¥60,000 retained profit). Full ¥428,864.58 was transferred out to Bank Cash Reserve on Dec 28; restarting requires ¥70,000 upfront trader margin.',
    },
  },
  'NEW-1776613360355:phase2': {
    capitalStructure: {
      hant: '擴大至 150 萬實盤規模（3/30 追加 ¥830,663 至 ¥1,527,113.59）',
      en: 'Scaled up to ¥1.5M live allocation (+¥830,663 added on Mar 30 to ¥1,527,113.59).',
    },
    cooperationTerms: {
      hant: '常規盈利提成模式，5/6 盈利提取 ¥92,327（同日向管理人支付分成 ¥20,000，我方留存 ¥72,327）',
      en: 'Standard performance-fee structure; ¥92,327 profit extracted on May 6 (¥20,000 fee paid, ¥72,327 retained).',
    },
    statusNote: {
      hant: '10 月大宗商品劇烈回調，截至 10/28 權益回落至 ¥427,213.98，終止 150 萬模式並切換至階段三保本合作。',
      en: 'Sharp commodity drawdown in Oct brought equity to ¥427,213.98 on Oct 28; ¥1.5M mandate ended and rolled into Phase 3 protected terms.',
    },
  },
  'NEW-1776613360355:phase1': {
    capitalStructure: {
      hant: '50 萬初始試運行本金（3/10 期初權益 ¥485,757.06）',
      en: '¥500K initial pilot capital (starting equity ¥485,757.06 on Mar 10).',
    },
    cooperationTerms: {
      hant: '初期盈利驗證階段，3/27 期末權益 ¥669,337.26（+37.79%），3/30 結算提取利潤 ¥169,337（4/15 支付管理人分成 ¥35,000，我方淨留存 ¥134,337）',
      en: 'Initial proof-of-profit pilot: ended Mar 27 at ¥669,337.26 (+37.79%); ¥169,337 profit extracted Mar 30 (¥35,000 fee paid Apr 15, ¥134,337 retained).',
    },
    statusNote: {
      hant: '階段一盈利驗證通過後於 3/30 擴倉至 150 萬進入階段二。',
      en: 'Validated profitability in Phase 1 and scaled up to ¥1.5M on Mar 30 for Phase 2.',
    },
  },
};

export function localizeProductName(name: string, lang: Lang): string {
  if (lang === 'zh') return name;
  const hit = PRODUCT_NAME_MAP[name];
  if (!hit) return name;
  return lang === 'en' ? hit.en : hit.hant;
}

export function localizePlatformName(platform: string, lang: Lang): string {
  if (lang === 'zh') return platform;
  const hit = PLATFORM_MAP[platform];
  if (!hit) return platform;
  return lang === 'en' ? hit.en : hit.hant;
}

export function localizeShortPlatform(platform: string, lang: Lang): string {
  const hit = SHORT_PLATFORM_MAP[platform];
  if (hit) return lang === 'en' ? hit.en : lang === 'zh-hant' ? hit.hant : hit.zh;
  const localized = localizePlatformName(platform, lang);
  return lang === 'zh' ? localized.replace('期货', '') : localized;
}

export function localizeProductFull(platform: string | undefined, name: string, lang: Lang): string {
  const n = localizeProductName(name, lang);
  if (!platform) return n;
  return `${localizePlatformName(platform, lang)} · ${n}`;
}

export function localizeInvestorName(name: string, lang: Lang): string {
  if (lang === 'zh') return name;
  const hit = INVESTOR_NAME_MAP[name];
  if (!hit) return name;
  return lang === 'en' ? hit.en : hit.hant;
}

export function localizeManagerName(name: string, lang: Lang): string {
  if (lang === 'zh') return name;
  const hit = MANAGER_NAME_MAP[name];
  if (!hit) return name;
  return lang === 'en' ? hit.en : hit.hant;
}

export function localizePhaseLabel(
  ph: { label: string; labelHant?: string; labelEn?: string },
  lang: Lang
): string {
  if (lang === 'en') return ph.labelEn || ph.label;
  if (lang === 'zh-hant') return ph.labelHant || ph.label;
  return ph.label;
}

export function localizePhaseShortLabel(
  ph: { label: string; labelHant?: string; labelEn?: string },
  lang: Lang
): string {
  const full = localizePhaseLabel(ph, lang);
  return full.split('（')[0].split('(')[0].trim();
}

export function localizeProductNotes(productId: string, notes: string, lang: Lang): string {
  if (lang === 'zh' || !notes) return notes;
  const hit = PRODUCT_NOTE_BY_ID[productId];
  if (!hit) return notes;
  return lang === 'en' ? hit.en : hit.hant;
}

export function localizePhaseField(
  productId: string,
  phaseId: string,
  field: 'capitalStructure' | 'cooperationTerms' | 'statusNote',
  fallback: string | undefined,
  lang: Lang
): string {
  if (!fallback) return '';
  if (lang === 'zh') return fallback;
  const hit = PHASE_TERMS_BY_KEY[`${productId}:${phaseId}`]?.[field];
  if (!hit) return fallback;
  return lang === 'en' ? hit.en : hit.hant;
}

const COMMON_NOTE_MAP: Record<string, { hant: string; en: string }> = {
  九宫格建仓: { hant: '九宮格建倉', en: '9-Box initial allocation' },
  九宫格等权建仓: { hant: '九宮格等權建倉', en: '9-Box equal-weight allocation' },
  初始投入: { hant: '初始投入', en: 'Initial deposit' },
  九宫格演示账户模拟入资: { hant: '九宮格演示帳戶模擬入資', en: 'Sample 9-Box simulated funding' },
  账户建立: { hant: '帳戶建立', en: 'Account Created' },
  '账户已录入平台。': { hant: '帳戶已錄入平台。', en: 'Account onboarded onto the platform.' },
  '账户已录入平台并启用独立加密分片。': {
    hant: '帳戶已錄入平台並啟用獨立加密分片。',
    en: 'Account onboarded with an isolated encrypted vault slice.',
  },
  演示组合说明: {
    hant: '演示組合說明',
    en: 'Sample Portfolio Overview',
  },
  '九宫格等权配置 9 类资产，每类 ¥100,000，合计 ¥900,000；指数日频数据，不含税费，仅作产品演示，不构成投资建议。': {
    hant: '九宮格等權配置 9 類資產，每類 ¥100,000，合計 ¥900,000；指數日頻資料，不含稅費，僅作產品演示，不構成投資建議。',
    en: 'Equal-weighted 9-box allocation across 9 asset sleeves (¥100,000 each, ¥900,000 total). Valued daily by benchmark indices, excluding fees and taxes. For demonstration only, not investment advice.',
  },
  '代持私募赎回收益转付（不计入利息）': {
    hant: '代持私募贖回收益轉付（不計入利息）',
    en: 'Nominee private-fund redemption gain transfer (excluded from interest)',
  },
  '保本协议利率调整沟通纪要（统一调至年化 3%）': {
    hant: '保本協議利率調整溝通紀要（統一調至年化 3%）',
    en: 'Principal-Protected Rate Adjustment Memo (Unified to 3% p.a.)',
  },
  '经 2027 年 1 月 2 日双方沟通确认，因底层期货与权益资产阶段性亏损较大，原 12% 固定年利率已超出策略实际承载能力，但在途 ¥1,750,000 本金继续履行保本承诺，固定年利率由 12% 统一下调至 3%，并追溯覆盖此前全部历史计息区间（自 2025-06-23 起统一按年化 3% 以 ACT/365 分段重算）。\n\n按年化 3% 重算，截至 2026-12-31 全周期累计应计利息为 ¥66,258.08（原 12% 口径为 ¥265,032.33），调整后按 ¥1,750,000 本金计年息为 ¥52,500.00，月均 ¥4,375.00，日均 ¥143.84。剔除 2026-03-27 代持私募赎回收益转付 ¥55,958 后，此前累计实际已发利息为 ¥129,041.17，较重算后的应计利息多发 ¥62,783.09（截至 2027-01-02 沟通当日应计利息为 ¥66,545.75，对应多发 ¥62,495.42）。\n\n对于已多发部分，双方约定按以下两种方式之一处理：\n1. 抵扣后续利息：保持 ¥1,750,000 在途本金不变，多发的 ¥62,783.09 计作预付利息，按年化 3% 可覆盖后续约 436 天（约 14.3 个月，至 2028 年 3 月）的应计利息，期间不再另行派息。\n2. 提前减少投资额度：将多发金额直接冲抵本金，投资本金由 ¥1,750,000 核减至约 ¥1,687,216.91（按 2027-01-02 口径为 ¥1,687,504.58），后续按核减后本金与年化 3% 重新计息。\n\n当前账本先维持 ¥1,750,000 本金不变，全周期利率调整为 3%，多发金额在系统中列示为「已预付抵扣」，后续如确定采用核减投资额度方案再作本金出金登记。': {
    hant: '經 2027 年 1 月 2 日雙方溝通確認，因底層期貨與權益資產階段性虧損較大，原 12% 固定年利率已超出策略實際承載能力，但在途 ¥1,750,000 本金繼續履行保本承諾，固定年利率由 12% 統一下調至 3%，並追溯覆蓋此前全部歷史計息區間（自 2025-06-23 起統一按年化 3% 以 ACT/365 分段重算）。\n\n按年化 3% 重算，截至 2026-12-31 全週期累計應計利息為 ¥66,258.08（原 12% 口徑為 ¥265,032.33），調整後按 ¥1,750,000 本金計年息為 ¥52,500.00，月均 ¥4,375.00，日均 ¥143.84。剔除 2026-03-27 代持私募贖回收益轉付 ¥55,958 後，此前累計實際已發利息為 ¥129,041.17，較重算後的應計利息多發 ¥62,783.09（截至 2027-01-02 溝通當日應計利息為 ¥66,545.75，對應多發 ¥62,495.42）。\n\n對於已多發部分，雙方約定按以下兩種方式之一處理：\n1. 抵扣後續利息：保持 ¥1,750,000 在途本金不變，多發的 ¥62,783.09 計作預付利息，按年化 3% 可覆蓋後續約 436 天（約 14.3 個月，至 2028 年 3 月）的應計利息，期間不再另行派息。\n2. 提前減少投資額度：將多發金額直接沖抵本金，投資本金由 ¥1,750,000 核減至約 ¥1,687,216.91（按 2027-01-02 口徑為 ¥1,687,504.58），後續按核減後本金與年化 3% 重新計息。\n\n當前帳本先維持 ¥1,750,000 本金不變，全週期利率調整為 3%，多發金額在系統中列示為「已預付抵扣」，後續如確定採用核減投資額度方案再作本金出金登記。',
    en: 'Confirmed on Jan 2, 2027 after mutual discussion: due to significant drawdowns in the underlying futures and equity strategies, the previous 12% annual fixed rate exceeds portfolio capacity. Principal protection on the active ¥1,750,000 remains in full effect, while the fixed annual rate is unified from 12% down to 3% retroactively across all historical accrual segments starting 2025-06-23 (ACT/365).\n\nRecalculated at 3% p.a., cumulative accrued interest through 2026-12-31 is ¥66,258.08 (vs. ¥265,032.33 under 12%), with ongoing accrual on ¥1,750,000 at ¥52,500.00/year (¥4,375.00/month, ¥143.84/day). Excluding the 2026-03-27 ¥55,958 nominee private-fund pass-through transfer, actual cumulative interest paid is ¥129,041.17, creating a ¥62,783.09 advance overpayment as of 2026-12-31 (¥62,495.42 as of 2027-01-02 against ¥66,545.75 accrued).\n\nBoth parties agreed to settle the excess amount via either option:\n1. Offset future interest: keep ¥1,750,000 principal unchanged and treat the ¥62,783.09 excess as prepaid interest covering roughly 436 days (~14.3 months, through March 2028) at 3% p.a. with no additional payouts during that span.\n2. Early principal reduction: apply the excess directly against principal, reducing active principal from ¥1,750,000 to ¥1,687,216.91 (or ¥1,687,504.58 as of 2027-01-02), with future 3% interest accruing on the reduced balance.\n\nFor now, the ledger keeps ¥1,750,000 principal intact, applies 3% retroactively, and displays the excess as Prepaid Credit until a principal-reduction withdrawal is formally elected.',
  },
};

export function localizeCommonNote(note: string | undefined, lang: Lang): string {
  if (!note || lang === 'zh') return note || '';
  const hit = COMMON_NOTE_MAP[note.trim()];
  if (!hit) return note;
  return lang === 'en' ? hit.en : hit.hant;
}

/** 轻量三语选择函数（用于局部组合句子） */
export function tr(lang: Lang, zhText: string, hantText: string, enText: string): string {
  return lang === 'en' ? enText : lang === 'zh-hant' ? hantText : zhText;
}
