import { ArrowRight, ShieldCheck } from 'lucide-react';
import {
  computeProductAnalytics,
  computeProductPhaseAnalytics,
  computeProductStageBreakdown,
  fmtCurrency,
  fmtCurrencyCompact,
  fmtNav,
  fmtPct,
  fmtSignedPct,
  type InvestorAnalytics,
  type ProductAnalytics,
} from '../core/finance';
import {
  resolveInvestorRole,
  type CommissionRecord,
  type InvestorV2,
  type ProductV2,
  type ProfitRecord,
} from '../core/schema';
import type { Lang } from '../i18n/dict';
import { tr } from '../i18n/localize';

interface CapitalJourneyCardProps {
  investor: InvestorV2;
  analytics: InvestorAnalytics;
  products: ProductV2[];
  profitRecords: ProfitRecord[];
  commissionRecords: CommissionRecord[];
  lang: Lang;
}

const CITIC_ID = 'NEW-1776613360355';
const CASH_RESERVE_ID = 'P-CASH-RESERVE';
const ZHONGTAI_ID = 'P-ZHONGTAI-INDEX';
const CMB_ID = 'NEW-1776613419305';
const EASTMONEY_ID = 'NEW-1776613390872';

export function CapitalJourneyCard({
  investor,
  analytics,
  products,
  profitRecords,
  commissionRecords,
  lang,
}: CapitalJourneyCardProps) {
  if (investor.demo) return null;

  const isProtected = analytics.isPrincipalProtected && investor.fixedRate != null;
  const isAggregate = resolveInvestorRole(investor) === 'aggregate';

  const productMap = new Map<string, ProductV2>(products.map((p) => [p.id, p]));
  const paMap = new Map<string, ProductAnalytics>();
  for (const p of products) {
    paMap.set(p.id, computeProductAnalytics(p, profitRecords));
  }

  const posById = new Map(analytics.positions.map((pos) => [pos.productId, pos]));

  const citicPos = posById.get(CITIC_ID);
  const citicProd = productMap.get(CITIC_ID);
  const citicPa = paMap.get(CITIC_ID);
  const cashPos = posById.get(CASH_RESERVE_ID);
  const citicTransferredToCash = Boolean(
    citicProd?.status === 'closed' &&
      citicProd.transition?.targetProductId === CASH_RESERVE_ID &&
      cashPos &&
      cashPos.marketValue > 0
  );

  const cmbPos = posById.get(CMB_ID);
  const emPos = posById.get(EASTMONEY_ID);
  const ztPos = posById.get(ZHONGTAI_ID);
  const ztPa = paMap.get(ZHONGTAI_ID);

  // ── 路径一：中信期货大宗商品三阶段拆解（仅对持有中信期货的投资者显示，如 002 妈妈与 007 总览） ──
  const hasCiticTrack = Boolean(
    citicPos &&
      citicProd &&
      citicPa &&
      (citicPos.totalSubscribedCost > 0 || citicPos.marketValue > 0 || citicTransferredToCash)
  );

  const citicTrack = (() => {
    if (!hasCiticTrack || !citicPos || !citicProd || !citicPa) return null;
    const ph2Principal =
      citicProd.phases.find((ph) => ph.id === 'phase2')?.ownerPrincipal ?? 1500000;
    const ph3Principal =
      citicProd.phases.find((ph) => ph.id === 'phase3')?.ownerPrincipal ?? 427213.98;
    const scale = isAggregate
      ? 1
      : citicPa.currentPhaseInvested > 0
        ? Math.min(1, citicPos.costBasis / citicPa.currentPhaseInvested)
        : citicTransferredToCash && cashPos && (citicProd.transition?.amount ?? 0) > 0
          ? Math.min(1, cashPos.marketValue / citicProd.transition!.amount)
          : ph2Principal > 0
            ? Math.min(1, citicPos.totalSubscribedCost / ph2Principal)
            : 1;
    const bd = computeProductStageBreakdown(
      citicProd,
      citicPa,
      profitRecords,
      commissionRecords,
      scale
    );

    const ph1 = computeProductPhaseAnalytics(
      citicProd,
      citicPa,
      profitRecords,
      commissionRecords,
      'phase1'
    );
    const ph2 = computeProductPhaseAnalytics(
      citicProd,
      citicPa,
      profitRecords,
      commissionRecords,
      'phase2'
    );
    const ph3 = computeProductPhaseAnalytics(
      citicProd,
      citicPa,
      profitRecords,
      commissionRecords,
      'phase3'
    );

    const initialPrincipal =
      bd.priorPeakPrincipal > 0 ? bd.priorPeakPrincipal : citicPos.totalSubscribedCost;
    const currentValue = citicTransferredToCash ? (cashPos?.marketValue ?? 0) : citicPos.marketValue;
    const ph3Cost = ph3Principal * scale;
    const ph3Retained = ph3.ownerRetained * scale;
    const ph3CombinedPnl = currentValue + ph3Retained - ph3Cost;
    const ph3CombinedReturn = ph3Cost > 0 ? ph3CombinedPnl / ph3Cost : 0;
    const totalRetained = bd.allCycleRetained;
    const totalRemaining = currentValue + totalRetained;
    const netPnl = totalRemaining - initialPrincipal;
    const netReturn = initialPrincipal > 0 ? netPnl / initialPrincipal : 0;

    return {
      transferredToCash: citicTransferredToCash,
      transferDate: citicProd.transition?.date || citicProd.closedAt || '2026-12-28',
      initialPrincipal,
      shareOfTotal: analytics.netInvested > 0 ? initialPrincipal / analytics.netInvested : 0,
      currentValue,
      currentCost: citicTransferredToCash ? ph3Cost : citicPos.costBasis,
      currentRetained: ph3Retained,
      priorRetained: bd.priorRetained,
      totalRetained,
      totalRemaining,
      netPnl,
      netReturn,
      bd,
      ph1: {
        startValue: ph1.startValue * scale,
        endValue: ph1.endValue * scale,
        phaseReturn: ph1.phaseReturn,
        extracted: ph1.extractedProfit * scale,
        commission: ph1.managerCommission * scale,
        retained: ph1.ownerRetained * scale,
      },
      ph2: {
        principal: ph2Principal * scale,
        endValue: bd.priorAccountEndValue,
        accountLoss: bd.priorAccountLoss,
        extracted: ph2.extractedProfit * scale,
        commission: ph2.managerCommission * scale,
        retained: ph2.ownerRetained * scale,
      },
      ph3: {
        cost: ph3Cost,
        managerMargin: (ph3.phase?.managerMargin ?? 0) * scale,
        compensation: (ph3.phase?.compensationReceived ?? 0) * scale,
        currentValue,
        extracted: ph3.extractedProfit * scale,
        commission: ph3.managerCommission * scale,
        retained: ph3Retained,
        combinedPnl: ph3CombinedPnl,
        combinedReturn: ph3CombinedReturn,
      },
    };
  })();

  // ── 路径二：原股基配置（招商银行基金 + 东方财富股票）→ 换仓转入中泰期货宽基期货 ──
  const hasRotationTrack = Boolean(cmbPos || emPos || ztPos);

  const rotationTrack = (() => {
    if (!hasRotationTrack) return null;
    const cmbInitial = cmbPos?.totalSubscribedCost ?? 0;
    const cmbTransferred = cmbPos?.totalRedeemedAmount ?? 0;
    const cmbPnl = cmbPos ? cmbPos.realizedPnl : 0;
    const cmbRet = cmbInitial > 0 ? cmbPnl / cmbInitial : 0;

    const emInitial = emPos?.totalSubscribedCost ?? 0;
    const emTransferred = emPos?.totalRedeemedAmount ?? 0;
    const emTail = emPos?.marketValue ?? 0;
    const emPnl = emPos ? emPos.totalPnl : 0;
    const emRet = emInitial > 0 ? emPnl / emInitial : 0;

    const initialPrincipal = cmbInitial + emInitial > 0 ? cmbInitial + emInitial : ztPos?.costBasis ?? 0;
    const rotatedToZt = cmbTransferred + emTransferred;
    const ztCost = ztPos?.costBasis ?? 0;
    const ztVal = ztPos?.marketValue ?? 0;
    const ztPnl = ztVal - ztCost;
    const ztRet = ztCost > 0 ? ztPnl / ztCost : 0;

    const totalRemaining = ztVal + emTail;
    const netPnl = totalRemaining - initialPrincipal;
    const netReturn = initialPrincipal > 0 ? netPnl / initialPrincipal : 0;

    return {
      initialPrincipal,
      shareOfTotal: analytics.netInvested > 0 ? initialPrincipal / analytics.netInvested : 0,
      cmb: {
        present: cmbInitial > 0,
        initial: cmbInitial,
        transferred: cmbTransferred,
        pnl: cmbPnl,
        ret: cmbRet,
      },
      em: {
        present: emInitial > 0 || emTail > 0,
        initial: emInitial,
        transferred: emTransferred,
        tail: emTail,
        pnl: emPnl,
        ret: emRet,
      },
      rotatedToZt,
      zt: {
        present: Boolean(ztPos),
        cost: ztCost,
        val: ztVal,
        pnl: ztPnl,
        ret: ztRet,
        unitNav: ztPa?.currentPhaseUnitNav ?? ztPos?.latestUnitNav ?? 1,
        unitNavRet: ztPa?.currentPhaseReturn ?? 0,
        mdd: ztPa?.currentPhaseMaxDrawdown ?? 0,
        isNotional: Boolean(ztPa?.currentPhaseDrawdownIsNotional),
      },
      totalRemaining,
      netPnl,
      netReturn,
    };
  })();

  if (!citicTrack && !rotationTrack) return null;

  // ── 顶部总账收口（原始投入 -> 在途总现值 + 已落袋净分红 = 实际总留存） ──
  const totalInitial = analytics.netInvested;
  const totalInTransit = analytics.totalMarketValue;
  const totalRetainedAll = citicTrack?.totalRetained ?? 0;
  const totalRemainingAll = totalInTransit + totalRetainedAll;
  const totalNetPnl = totalRemainingAll - totalInitial;
  const totalNetReturn = totalInitial > 0 ? totalNetPnl / totalInitial : 0;
  const stage1RotationLoss =
    (rotationTrack?.cmb.pnl ?? 0) + (rotationTrack?.em.pnl ?? 0);

  const initialBreakdownParts: string[] = [];
  if (citicTrack) {
    initialBreakdownParts.push(
      `${tr(lang, '中信期货', '中信期貨', 'CITIC Futures')} ${fmtCurrencyCompact(citicTrack.initialPrincipal, lang)}`
    );
  }
  if (rotationTrack) {
    initialBreakdownParts.push(
      `${tr(lang, '股基换仓', '股基換倉', 'Fund & Equity Rotation')} ${fmtCurrencyCompact(rotationTrack.initialPrincipal, lang)}`
    );
  }

  const inTransitParts: string[] = [];
  if (citicTrack && citicTrack.currentValue > 0) {
    inTransitParts.push(
      citicTrack.transferredToCash
        ? `${tr(lang, '现金备用', '現金備用', 'Cash Reserve')} ${fmtCurrencyCompact(citicTrack.currentValue, lang)}`
        : `${tr(lang, '中信', '中信', 'CITIC')} ${fmtCurrencyCompact(citicTrack.currentValue, lang)}`
    );
  }
  if (rotationTrack && rotationTrack.zt.val > 0) {
    inTransitParts.push(
      `${tr(lang, '中泰', '中泰', 'Zhongtai')} ${fmtCurrencyCompact(rotationTrack.zt.val, lang)}`
    );
  }
  if (rotationTrack && rotationTrack.em.tail > 0) {
    inTransitParts.push(
      `${tr(lang, '股票尾仓', '股票尾倉', 'Equity Tail')} ${fmtCurrencyCompact(rotationTrack.em.tail, lang)}`
    );
  }

  const trackNumberA = citicTrack ? tr(lang, '路径一', '路徑一', 'Track 1') : '';
  const trackNumberB = citicTrack
    ? tr(lang, '路径二', '路徑二', 'Track 2')
    : tr(lang, '主路径', '主路徑', 'Core Track');

  return (
    <section className="kh-card p-5 sm:p-6 flex flex-col gap-5">
      {/* 模块头部 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[var(--brand)]" />
            <h2 className="text-[0.98rem] font-extrabold tracking-tight text-[var(--text-primary)]">
              {tr(
                lang,
                '实际资金运作去向与当前留存全览',
                '實際資金運作去向與當前留存全覽',
                'Capital Journey & Current Retention Overview'
              )}
            </h2>
            <span className="kh-squircle rounded-[6px] bg-[var(--surface-2)] px-2 py-0.5 text-[0.7rem] font-semibold text-[var(--text-secondary)]">
              {tr(lang, '实盘账本溯源', '實盤帳本溯源', 'Live Ledger Trace')}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-tertiary)]">
            {isProtected
              ? tr(
                  lang,
                  `按实际投入的 ${fmtCurrency(totalInitial)} 逐阶段拆解每笔资金的投向、盈亏变动与当前剩余资产，保本协议权益仍按约定全额保障`,
                  `按實際投入的 ${fmtCurrency(totalInitial)} 逐階段拆解每筆資金的投向、盈虧變動與當前剩餘資產，保本協議權益仍按約定全額保障`,
                  `Stage-by-stage breakdown of your ${fmtCurrency(totalInitial)} principal deployment, strategy P&L, and remaining assets; contractual principal and fixed interest remain fully protected.`
                )
              : tr(
                  lang,
                  `按实际投入的 ${fmtCurrency(totalInitial)} 逐阶段梳理各策略的投入、换仓损益、已落袋分红与当前剩余资产`,
                  `按實際投入的 ${fmtCurrency(totalInitial)} 逐階段梳理各策略的投入、換倉損益、已落袋分紅與當前剩餘資產`,
                  `Stage-by-stage trace of ${fmtCurrency(totalInitial)} invested across strategies, rotation P&L, realized distributions, and remaining holdings.`
                )}
          </p>
        </div>

        <span className="num text-xs text-[var(--text-tertiary)]">
          {tr(lang, '核算基准日', '核算基準日', 'As of')}{' '}
          <strong className="font-semibold text-[var(--text-secondary)]">
            {analytics.latestUpdateDate || '-'}
          </strong>
        </span>
      </div>

      {/* 顶部 4 栏总览收口条 */}
      <div className="kh-squircle grid grid-cols-1 divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)]/65 sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
        <div className="p-4 sm:border-b sm:border-r xl:border-b-0 xl:border-r-0 border-[var(--border-subtle)]">
          <div className="kh-label">{tr(lang, '实际投入本金', '實際投入本金', 'Original Capital Invested')}</div>
          <div className="num mt-1.5 text-[1.35rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
            {fmtCurrency(totalInitial)}
          </div>
          <div className="num mt-1.5 text-[0.72rem] text-[var(--text-tertiary)]">
            {initialBreakdownParts.join(' + ')}
          </div>
        </div>

        <div className="p-4 sm:border-b xl:border-b-0 border-[var(--border-subtle)]">
          <div className="kh-label">
            {citicTrack?.transferredToCash
              ? tr(lang, '当前持有资产现值', '當前持有資產現值', 'Current Holdings Value')
              : tr(lang, '当前在途账户现值', '當前在途帳戶現值', 'Active Account Value')}
          </div>
          <div className="num mt-1.5 text-[1.35rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
            {fmtCurrency(totalInTransit)}
          </div>
          <div className="num mt-1.5 text-[0.72rem] text-[var(--text-tertiary)]">
            {inTransitParts.join(' + ') || '-'}
          </div>
        </div>

        {totalRetainedAll > 0 && citicTrack ? (
          <div className="p-4 sm:border-r xl:border-r-0 border-[var(--border-subtle)]">
            <div className="kh-label">
              {tr(lang, '累计已落袋净分红', '累計已落袋淨分紅', 'Cumulative Realized Profit')}
            </div>
            <div className="num mt-1.5 text-[1.35rem] font-extrabold tracking-[-0.02em] text-[var(--up)] leading-none">
              +{fmtCurrency(totalRetainedAll)}
            </div>
            <div className="num mt-1.5 text-[0.72rem] text-[var(--text-tertiary)]">
              {tr(
                lang,
                `前序阶段 +${fmtCurrencyCompact(citicTrack.priorRetained, lang)} · 本期阶段三 +${fmtCurrencyCompact(citicTrack.currentRetained, lang)}`,
                `前序階段 +${fmtCurrencyCompact(citicTrack.priorRetained, lang)} · 本期階段三 +${fmtCurrencyCompact(citicTrack.currentRetained, lang)}`,
                `Prior +${fmtCurrencyCompact(citicTrack.priorRetained, lang)} · Phase 3 +${fmtCurrencyCompact(citicTrack.currentRetained, lang)}`
              )}
            </div>
          </div>
        ) : (
          <div className="p-4 sm:border-r xl:border-r-0 border-[var(--border-subtle)]">
            <div className="kh-label">
              {tr(lang, '第一阶段股基换仓损益', '第一階段股基換倉損益', 'Stage 1 Fund & Equity P&L')}
            </div>
            <div
              className="num mt-1.5 text-[1.35rem] font-extrabold tracking-[-0.02em] leading-none"
              style={{ color: stage1RotationLoss >= 0 ? 'var(--up)' : 'var(--down)' }}
            >
              {stage1RotationLoss >= 0 ? '+' : ''}
              {fmtCurrency(stage1RotationLoss)}
            </div>
            <div className="num mt-1.5 text-[0.72rem] text-[var(--text-tertiary)]">
              {tr(
                lang,
                `招行清盘 ${fmtCurrency(rotationTrack?.cmb.pnl ?? 0)} · 东财股票 ${fmtCurrency(rotationTrack?.em.pnl ?? 0)}`,
                `招行清盤 ${fmtCurrency(rotationTrack?.cmb.pnl ?? 0)} · 東財股票 ${fmtCurrency(rotationTrack?.em.pnl ?? 0)}`,
                `CMB Fund ${fmtCurrency(rotationTrack?.cmb.pnl ?? 0)} · East Money ${fmtCurrency(rotationTrack?.em.pnl ?? 0)}`
              )}
            </div>
          </div>
        )}

        <div className="p-4 bg-[var(--brand-soft)]/45">
          <div className="kh-label text-[var(--brand)]">
            {tr(lang, '实际总留存资产', '實際總留存資產', 'Total Retained Assets')}
            {totalRetainedAll > 0 ? tr(lang, '（含已落袋）', '（含已落袋）', ' (Incl. Realized)') : ''}
          </div>
          <div className="num mt-1.5 text-[1.35rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
            {fmtCurrency(totalRemainingAll)}
          </div>
          <div
            className="num mt-1.5 text-[0.72rem] font-semibold"
            style={{ color: totalNetPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
          >
            {tr(lang, '较原投', '較原投', 'vs. Initial')} {totalNetPnl >= 0 ? '+' : ''}
            {fmtCurrency(totalNetPnl)} ({fmtSignedPct(totalNetReturn)})
          </div>
        </div>
      </div>

      {/* 逐路径演变详单 */}
      <div className="flex flex-col gap-4">
        {/* ═══ 路径一：中信期货 · 大宗商品期货三阶段全历程 ═══ */}
        {citicTrack && (
          <div className="kh-squircle overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-2)]/60 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="kh-squircle rounded-[6px] bg-[var(--brand-soft)] px-2 py-0.5 text-[0.7rem] font-bold text-[var(--brand)]">
                  {trackNumberA}
                </span>
                <span className="text-sm font-bold text-[var(--text-primary)]">
                  {citicTrack.transferredToCash
                    ? tr(
                        lang,
                        '中信期货 · 大宗商品期货 → 银行现金备用金',
                        '中信期貨 · 大宗商品期貨 → 銀行現金備用金',
                        'CITIC Commodity Futures → Bank Cash Reserve'
                      )
                    : tr(
                        lang,
                        '中信期货 · 大宗商品期货',
                        '中信期貨 · 大宗商品期貨',
                        'CITIC Futures · Commodity Futures'
                      )}
                </span>
                <span className="num text-xs text-[var(--text-tertiary)]">
                  {tr(
                    lang,
                    `初始投入 ${fmtCurrency(citicTrack.initialPrincipal)}（占总本金 ${(citicTrack.shareOfTotal * 100).toFixed(1)}%）`,
                    `初始投入 ${fmtCurrency(citicTrack.initialPrincipal)}（占總本金 ${(citicTrack.shareOfTotal * 100).toFixed(1)}%）`,
                    `Initial ${fmtCurrency(citicTrack.initialPrincipal)} (${(citicTrack.shareOfTotal * 100).toFixed(1)}% of capital)`
                  )}
                </span>
              </div>
              <div className="num flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[var(--text-tertiary)]">
                  {citicTrack.transferredToCash
                    ? tr(lang, '现金备用', '現金備用', 'Cash Reserve')
                    : tr(lang, '在途', '在途', 'Active')}{' '}
                  <strong className="text-[var(--text-primary)]">
                    {fmtCurrency(citicTrack.currentValue)}
                  </strong>
                </span>
                <span className="text-[var(--text-tertiary)]">+</span>
                <span className="font-semibold text-[var(--up)]">
                  {tr(lang, '已落袋', '已落袋', 'Realized')} {fmtCurrency(citicTrack.totalRetained)}
                </span>
                <span className="text-[var(--text-tertiary)]">=</span>
                <span className="font-bold text-[var(--text-primary)]">
                  {tr(lang, '本路径留存', '本路徑留存', 'Track Total')}{' '}
                  {fmtCurrency(citicTrack.totalRemaining)}
                </span>
                <span
                  className="text-[0.72rem] font-semibold"
                  style={{ color: citicTrack.netPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
                >
                  ({citicTrack.netPnl >= 0 ? '+' : ''}
                  {fmtCurrency(citicTrack.netPnl)} / {fmtSignedPct(citicTrack.netReturn)})
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 p-4 lg:grid-cols-3">
              {/* 阶段一 */}
              <div className="kh-squircle flex flex-col justify-between gap-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--surface-2)]/40 p-3.5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {tr(lang, '阶段一 · 50 万试运行', '階段一 · 50 萬試運行', 'Phase 1 · ¥500K Pilot')}
                    </span>
                    <span className="num text-[0.68rem] text-[var(--text-tertiary)]">
                      3/10 – 3/27
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {lang === 'en' ? (
                      <>
                        Started live pilot at{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph1.startValue)}
                        </span>
                        , growing to{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph1.endValue)}
                        </span>{' '}
                        (
                        <span className="num font-semibold text-[var(--up)]">
                          {fmtSignedPct(citicTrack.ph1.phaseReturn)}
                        </span>
                        ) before scaling into Phase 2.
                      </>
                    ) : lang === 'zh-hant' ? (
                      <>
                        初始試跑約{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph1.startValue)}
                        </span>
                        ，期末權益升至{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph1.endValue)}
                        </span>
                        （
                        <span className="num font-semibold text-[var(--up)]">
                          {fmtSignedPct(citicTrack.ph1.phaseReturn)}
                        </span>
                        ），盈利驗證通過後擴倉進入階段二。
                      </>
                    ) : (
                      <>
                        初始试跑约{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph1.startValue)}
                        </span>
                        ，期末权益升至{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph1.endValue)}
                        </span>
                        （
                        <span className="num font-semibold text-[var(--up)]">
                          {fmtSignedPct(citicTrack.ph1.phaseReturn)}
                        </span>
                        ），盈利验证通过后扩仓进入阶段二。
                      </>
                    )}
                  </p>
                </div>
                <div className="num border-t border-[var(--border-subtle)] pt-2 text-[0.72rem] flex flex-wrap items-baseline justify-between gap-1">
                  <span className="text-[var(--text-tertiary)]">
                    {tr(lang, '提取', '提取', 'Extracted')} {fmtCurrency(citicTrack.ph1.extracted)} ·{' '}
                    {tr(lang, '分成', '分成', 'Fee')} -{fmtCurrency(citicTrack.ph1.commission)}
                  </span>
                  <span className="font-bold text-[var(--up)]">
                    {tr(lang, '净落袋', '淨落袋', 'Net Realized')} +{fmtCurrency(citicTrack.ph1.retained)}
                  </span>
                </div>
              </div>

              {/* 阶段二 */}
              <div className="kh-squircle flex flex-col justify-between gap-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--surface-2)]/40 p-3.5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {tr(
                        lang,
                        '阶段二 · 150 万扩仓运行',
                        '階段二 · 150 萬擴倉運行',
                        'Phase 2 · ¥1.5M Scaled Mandate'
                      )}
                    </span>
                    <span className="num text-[0.68rem] text-[var(--text-tertiary)]">
                      3/30 – 10/28
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {lang === 'en' ? (
                      <>
                        Scaled to{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph2.principal)}
                        </span>
                        ; extracted {fmtCurrency(citicTrack.ph2.extracted)} on May 6 (fee{' '}
                        {fmtCurrency(citicTrack.ph2.commission)}, net retained{' '}
                        <span className="num font-semibold text-[var(--up)]">
                          +{fmtCurrency(citicTrack.ph2.retained)}
                        </span>
                        ). Sharp October commodity pullback reduced equity to{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph2.endValue)}
                        </span>{' '}
                        (account drawdown{' '}
                        <span className="num font-semibold text-[var(--down)]">
                          {fmtCurrency(citicTrack.ph2.accountLoss)}
                        </span>
                        ).
                      </>
                    ) : lang === 'zh-hant' ? (
                      <>
                        擴倉至{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph2.principal)}
                        </span>
                        ，5/6 盈利提取 {fmtCurrency(citicTrack.ph2.extracted)}（分成{' '}
                        {fmtCurrency(citicTrack.ph2.commission)}、中途淨留存{' '}
                        <span className="num font-semibold text-[var(--up)]">
                          +{fmtCurrency(citicTrack.ph2.retained)}
                        </span>
                        ）。10 月商品劇烈回調，帳戶回落至{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph2.endValue)}
                        </span>
                        （帳面回撤{' '}
                        <span className="num font-semibold text-[var(--down)]">
                          {fmtCurrency(citicTrack.ph2.accountLoss)}
                        </span>
                        ）。
                      </>
                    ) : (
                      <>
                        扩仓至{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph2.principal)}
                        </span>
                        ，5/6 盈利提取 {fmtCurrency(citicTrack.ph2.extracted)}（分成{' '}
                        {fmtCurrency(citicTrack.ph2.commission)}、中途净留存{' '}
                        <span className="num font-semibold text-[var(--up)]">
                          +{fmtCurrency(citicTrack.ph2.retained)}
                        </span>
                        ）。10 月商品剧烈回调，账户回落至{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph2.endValue)}
                        </span>
                        （账面回撤{' '}
                        <span className="num font-semibold text-[var(--down)]">
                          {fmtCurrency(citicTrack.ph2.accountLoss)}
                        </span>
                        ）。
                      </>
                    )}
                  </p>
                </div>
                <div className="num border-t border-[var(--border-subtle)] pt-2 text-[0.72rem] flex flex-wrap items-baseline justify-between gap-1">
                  <span className="text-[var(--text-tertiary)]">
                    {tr(lang, '前序两阶段分红', '前序兩階段分紅', 'Prior Distributions')} +
                    {fmtCurrency(citicTrack.priorRetained)}
                  </span>
                  <span className="font-semibold text-[var(--down)]">
                    {tr(lang, '计入分红净损益', '計入分紅淨損益', 'Net P&L w/ Dist.')}{' '}
                    {fmtCurrency(citicTrack.bd.priorNetPnlWithDiv)}
                  </span>
                </div>
              </div>

              {/* 阶段三（当前或已结清转现金备用） */}
              <div
                className="kh-squircle flex flex-col justify-between gap-2.5 rounded-[10px] border p-3.5"
                style={{
                  borderColor: 'var(--brand-border)',
                  background: 'var(--brand-soft)',
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--brand)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)]" />
                      {citicTrack.transferredToCash
                        ? tr(
                            lang,
                            '阶段三 · 43 万保本结清 → 转现金备用',
                            '階段三 · 43 萬保本結清 → 轉現金備用',
                            'Phase 3 · ¥430K Settled → Cash Reserve'
                          )
                        : tr(
                            lang,
                            '阶段三 · 43 万保本五五分（当前）',
                            '階段三 · 43 萬保本五五分（當前）',
                            'Phase 3 · ¥430K Protected 50/50 (Active)'
                          )}
                    </span>
                    <span className="num text-[0.68rem] text-[var(--text-tertiary)]">
                      {citicTrack.transferredToCash
                        ? '11/09 – 12/28'
                        : tr(lang, '11/09 起', '11/09 起', 'From Nov 9')}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {lang === 'en' ? (
                      <>
                        Rolled{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph3.cost)}
                        </span>{' '}
                        into principal-protected terms (trader posted{' '}
                        {fmtCurrencyCompact(citicTrack.ph3.managerMargin, lang)} margin), extracting{' '}
                        {fmtCurrencyCompact(citicTrack.ph3.extracted, lang)} at 50/50 split for{' '}
                        <span className="num font-semibold text-[var(--up)]">
                          +{fmtCurrency(citicTrack.ph3.retained)}
                        </span>{' '}
                        net realized. After Dec 14 pause, trader topped up{' '}
                        {fmtCurrencyCompact(citicTrack.ph3.compensation, lang)} to restore{' '}
                        <span className="num font-bold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph3.currentValue)}
                        </span>
                        {citicTrack.transferredToCash
                          ? ', transferred out on Dec 28 to bank cash reserve.'
                          : '.'}
                      </>
                    ) : lang === 'zh-hant' ? (
                      <>
                        以結轉餘額{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph3.cost)}
                        </span>{' '}
                        切入保本合作（操盤手打入{' '}
                        {fmtCurrencyCompact(citicTrack.ph3.managerMargin, lang)} 保證金），盈利取出{' '}
                        {fmtCurrencyCompact(citicTrack.ph3.extracted, lang)} 五五分成後淨落袋{' '}
                        <span className="num font-semibold text-[var(--up)]">
                          +{fmtCurrency(citicTrack.ph3.retained)}
                        </span>
                        。12/14 停運後操盤手按約補款{' '}
                        {fmtCurrencyCompact(citicTrack.ph3.compensation, lang)}
                        {citicTrack.transferredToCash ? '回補至 ' : '，當前在途現值 '}
                        <span className="num font-bold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph3.currentValue)}
                        </span>
                        {citicTrack.transferredToCash
                          ? '，12/28 已轉出至銀行作為現金備用金留存。'
                          : '。'}
                      </>
                    ) : (
                      <>
                        以结转余额{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph3.cost)}
                        </span>{' '}
                        切入保本合作（操盘手打入{' '}
                        {fmtCurrencyCompact(citicTrack.ph3.managerMargin, lang)} 保证金），盈利取出{' '}
                        {fmtCurrencyCompact(citicTrack.ph3.extracted, lang)} 五五分成后净落袋{' '}
                        <span className="num font-semibold text-[var(--up)]">
                          +{fmtCurrency(citicTrack.ph3.retained)}
                        </span>
                        。12/14 停运后操盘手按约补款{' '}
                        {fmtCurrencyCompact(citicTrack.ph3.compensation, lang)}
                        {citicTrack.transferredToCash ? '回补至 ' : '，当前在途现值 '}
                        <span className="num font-bold text-[var(--text-primary)]">
                          {fmtCurrency(citicTrack.ph3.currentValue)}
                        </span>
                        {citicTrack.transferredToCash
                          ? '，12/28 已转出至银行作为现金备用金留存。'
                          : '。'}
                      </>
                    )}
                  </p>
                </div>
                <div className="num border-t border-[var(--border-subtle)] pt-2 text-[0.72rem] flex flex-wrap items-baseline justify-between gap-1">
                  <span className="text-[var(--text-secondary)]">
                    {citicTrack.transferredToCash
                      ? tr(lang, '现金备用', '現金備用', 'Cash Reserve')
                      : tr(lang, '在途', '在途', 'Active')}{' '}
                    {fmtCurrency(citicTrack.ph3.currentValue)} +{' '}
                    {tr(lang, '落袋', '落袋', 'Realized')} {fmtCurrency(citicTrack.ph3.retained)}
                  </span>
                  <span className="font-bold text-[var(--up)]">
                    {tr(lang, '本期净赚', '本期淨賺', 'Stage Net')} +
                    {fmtCurrency(citicTrack.ph3.combinedPnl)} (
                    {fmtSignedPct(citicTrack.ph3.combinedReturn)})
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ═══ 路径二：股票 + 基金 → 换仓转入中泰期货宽基期货 ═══ */}
        {rotationTrack && (
          <div className="kh-squircle overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-2)]/60 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="kh-squircle rounded-[6px] bg-[var(--brand-soft)] px-2 py-0.5 text-[0.7rem] font-bold text-[var(--brand)]">
                  {trackNumberB}
                </span>
                <span className="text-sm font-bold text-[var(--text-primary)]">
                  {tr(
                    lang,
                    '基金与股票配置 → 换仓中泰期货（宽基期货）',
                    '基金與股票配置 → 換倉中泰期貨（寬基期貨）',
                    'Mutual Funds & Equities → Rotated to Zhongtai Index Futures'
                  )}
                </span>
                <span className="num text-xs text-[var(--text-tertiary)]">
                  {tr(
                    lang,
                    `初始投入 ${fmtCurrency(rotationTrack.initialPrincipal)}（占总本金 ${(rotationTrack.shareOfTotal * 100).toFixed(1)}%）`,
                    `初始投入 ${fmtCurrency(rotationTrack.initialPrincipal)}（占總本金 ${(rotationTrack.shareOfTotal * 100).toFixed(1)}%）`,
                    `Initial ${fmtCurrency(rotationTrack.initialPrincipal)} (${(rotationTrack.shareOfTotal * 100).toFixed(1)}% of capital)`
                  )}
                </span>
              </div>
              <div className="num flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[var(--text-tertiary)]">
                  {tr(lang, '中泰在途', '中泰在途', 'Zhongtai Active')}{' '}
                  <strong className="text-[var(--text-primary)]">
                    {fmtCurrency(rotationTrack.zt.val)}
                  </strong>
                </span>
                {rotationTrack.em.tail > 0 && (
                  <>
                    <span className="text-[var(--text-tertiary)]">+</span>
                    <span className="text-[var(--text-tertiary)]">
                      {tr(lang, '股票尾仓', '股票尾倉', 'Equity Tail')}{' '}
                      <strong className="text-[var(--text-primary)]">
                        {fmtCurrency(rotationTrack.em.tail)}
                      </strong>
                    </span>
                  </>
                )}
                <span className="text-[var(--text-tertiary)]">=</span>
                <span className="font-bold text-[var(--text-primary)]">
                  {tr(lang, '本路径留存', '本路徑留存', 'Track Total')}{' '}
                  {fmtCurrency(rotationTrack.totalRemaining)}
                </span>
                <span
                  className="text-[0.72rem] font-semibold"
                  style={{ color: rotationTrack.netPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
                >
                  ({fmtSignedPct(rotationTrack.netReturn)})
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 p-4 lg:grid-cols-[1.2fr_auto_1fr] items-stretch">
              {/* 第一阶段：初始各投一半（招行基金 + 东财股票） */}
              <div className="kh-squircle flex flex-col justify-between gap-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--surface-2)]/40 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {tr(
                      lang,
                      '第一阶段 · 基金与股票各投一半',
                      '第一階段 · 基金與股票各投一半',
                      'Stage 1 · 50/50 Funds & Equities'
                    )}
                  </span>
                  <span className="num text-[0.68rem] text-[var(--text-tertiary)]">
                    {tr(lang, '合计', '合計', 'Total')} {fmtCurrency(rotationTrack.initialPrincipal)}
                  </span>
                </div>

                <div className="flex flex-col divide-y divide-[var(--border-subtle)] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--surface)]/80 px-3">
                  {rotationTrack.cmb.present && (
                    <div className="py-2 flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {tr(lang, '招商银行 · 基金', '招商銀行 · 基金', 'CMB · Mutual Funds')}
                        </span>
                        <span className="ml-1.5 text-[0.7rem] text-[var(--text-tertiary)]">
                          {tr(lang, '初始', '初始', 'Init')} {fmtCurrency(rotationTrack.cmb.initial)} →{' '}
                          {tr(lang, '11/27 清盘转出', '11/27 清盤轉出', 'Liquidated Nov 27')}{' '}
                          <span className="num font-semibold text-[var(--brand)]">
                            {fmtCurrency(rotationTrack.cmb.transferred)}
                          </span>
                        </span>
                      </div>
                      <span className="num font-semibold text-[var(--down)]">
                        {fmtCurrency(rotationTrack.cmb.pnl)} ({fmtSignedPct(rotationTrack.cmb.ret)})
                      </span>
                    </div>
                  )}

                  {rotationTrack.em.present && (
                    <div className="py-2 flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {tr(lang, '东方财富 · 股票', '東方財富 · 股票', 'East Money · Equities')}
                        </span>
                        <span className="ml-1.5 text-[0.7rem] text-[var(--text-tertiary)]">
                          {tr(lang, '初始', '初始', 'Init')} {fmtCurrency(rotationTrack.em.initial)} →{' '}
                          {tr(lang, '减仓转出', '減倉轉出', 'Rotated')}{' '}
                          <span className="num font-semibold text-[var(--brand)]">
                            {fmtCurrency(rotationTrack.em.transferred)}
                          </span>{' '}
                          + {tr(lang, '尾仓', '尾倉', 'Tail')}{' '}
                          <span className="num font-semibold text-[var(--text-primary)]">
                            {fmtCurrency(rotationTrack.em.tail)}
                          </span>
                        </span>
                      </div>
                      <span className="num font-semibold text-[var(--down)]">
                        {fmtCurrency(rotationTrack.em.pnl)} ({fmtSignedPct(rotationTrack.em.ret)})
                      </span>
                    </div>
                  )}
                </div>

                <div className="num text-[0.72rem] text-[var(--text-tertiary)] flex flex-wrap items-baseline justify-between gap-1">
                  <span>
                    {tr(lang, '换仓转入中泰期货', '換倉轉入中泰期貨', 'Rotated to Zhongtai Futures')}{' '}
                    <strong className="text-[var(--brand)]">
                      {fmtCurrency(rotationTrack.rotatedToZt)}
                    </strong>
                  </span>
                  {rotationTrack.em.tail > 0 && (
                    <span>
                      {tr(lang, '另留股票尾仓', '另留股票尾倉', 'Residual Equity Tail')}{' '}
                      <strong className="text-[var(--text-primary)]">
                        {fmtCurrency(rotationTrack.em.tail)}
                      </strong>
                    </span>
                  )}
                </div>
              </div>

              {/* 桌面端流转箭头 */}
              <div className="hidden lg:flex items-center justify-center px-0.5 text-[var(--text-tertiary)]">
                <ArrowRight size={16} />
              </div>

              {/* 第二阶段：转入中泰期货宽基期货（当前） */}
              <div
                className="kh-squircle flex flex-col justify-between gap-2.5 rounded-[10px] border p-3.5"
                style={{
                  borderColor: 'var(--brand-border)',
                  background: 'var(--brand-soft)',
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--brand)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)]" />
                      {tr(
                        lang,
                        '第二阶段 · 中泰期货宽基期货（当前）',
                        '第二階段 · 中泰期貨寬基期貨（當前）',
                        'Stage 2 · Zhongtai Index Futures (Active)'
                      )}
                    </span>
                    <span className="num text-[0.68rem] text-[var(--text-tertiary)]">
                      {tr(lang, '9/18 起主力运行', '9/18 起主力運行', 'Active since Sep 18')}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {lang === 'en' ? (
                      <>
                        Received{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(rotationTrack.zt.cost)}
                        </span>{' '}
                        in rotated capital; latest equity stands at{' '}
                        <span className="num font-bold text-[var(--text-primary)]">
                          {fmtCurrency(rotationTrack.zt.val)}
                        </span>{' '}
                        (stage change{' '}
                        <span
                          className="num font-semibold"
                          style={{ color: rotationTrack.zt.pnl >= 0 ? 'var(--up)' : 'var(--down)' }}
                        >
                          {rotationTrack.zt.pnl >= 0 ? '+' : ''}
                          {fmtCurrency(rotationTrack.zt.pnl)} ({fmtSignedPct(rotationTrack.zt.ret)})
                        </span>
                        ). Current stage {rotationTrack.zt.isNotional ? 'notional NAV ' : 'NAV '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtNav(rotationTrack.zt.unitNav)}
                        </span>{' '}
                        ({fmtSignedPct(rotationTrack.zt.unitNavRet)}), max drawdown -
                        {fmtPct(rotationTrack.zt.mdd)}.
                      </>
                    ) : lang === 'zh-hant' ? (
                      <>
                        承接轉入本金{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(rotationTrack.zt.cost)}
                        </span>
                        ，截至最新估值日帳戶現值{' '}
                        <span className="num font-bold text-[var(--text-primary)]">
                          {fmtCurrency(rotationTrack.zt.val)}
                        </span>
                        （本階段變動{' '}
                        <span
                          className="num font-semibold"
                          style={{ color: rotationTrack.zt.pnl >= 0 ? 'var(--up)' : 'var(--down)' }}
                        >
                          {rotationTrack.zt.pnl >= 0 ? '+' : ''}
                          {fmtCurrency(rotationTrack.zt.pnl)} ({fmtSignedPct(rotationTrack.zt.ret)})
                        </span>
                        ）。策略當前階段{rotationTrack.zt.isNotional ? '名義淨值 ' : '淨值 '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtNav(rotationTrack.zt.unitNav)}
                        </span>
                        （{fmtSignedPct(rotationTrack.zt.unitNavRet)}），最大回撤 -
                        {fmtPct(rotationTrack.zt.mdd)}。
                      </>
                    ) : (
                      <>
                        承接转入本金{' '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtCurrency(rotationTrack.zt.cost)}
                        </span>
                        ，截至最新估值日账户现值{' '}
                        <span className="num font-bold text-[var(--text-primary)]">
                          {fmtCurrency(rotationTrack.zt.val)}
                        </span>
                        （本阶段变动{' '}
                        <span
                          className="num font-semibold"
                          style={{ color: rotationTrack.zt.pnl >= 0 ? 'var(--up)' : 'var(--down)' }}
                        >
                          {rotationTrack.zt.pnl >= 0 ? '+' : ''}
                          {fmtCurrency(rotationTrack.zt.pnl)} ({fmtSignedPct(rotationTrack.zt.ret)})
                        </span>
                        ）。策略当前阶段{rotationTrack.zt.isNotional ? '名义净值 ' : '净值 '}
                        <span className="num font-semibold text-[var(--text-primary)]">
                          {fmtNav(rotationTrack.zt.unitNav)}
                        </span>
                        （{fmtSignedPct(rotationTrack.zt.unitNavRet)}），最大回撤 -
                        {fmtPct(rotationTrack.zt.mdd)}。
                      </>
                    )}
                  </p>
                </div>

                <div className="num border-t border-[var(--border-subtle)] pt-2 text-[0.72rem] flex flex-wrap items-baseline justify-between gap-1">
                  <span className="text-[var(--text-secondary)]">
                    {tr(lang, '中泰', '中泰', 'Zhongtai')} {fmtCurrency(rotationTrack.zt.val)}
                    {rotationTrack.em.tail > 0
                      ? ` + ${tr(lang, '尾仓', '尾倉', 'Tail')} ${fmtCurrency(rotationTrack.em.tail)}`
                      : ''}
                  </span>
                  <span className="font-bold text-[var(--text-primary)]">
                    {tr(lang, '剩余', '剩餘', 'Remaining')} {fmtCurrency(rotationTrack.totalRemaining)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 底部总账核对收口与保本提示 */}
      <div className="kh-squircle flex flex-col gap-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--surface-2)]/65 px-4 py-3 text-xs">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[var(--text-secondary)]">
          <span>
            <strong className="text-[var(--text-primary)]">
              {tr(lang, '总账收口：', '總帳收口：', 'Ledger Summary: ')}
            </strong>
            {tr(lang, '实际投入', '實際投入', 'Invested')}{' '}
            <span className="num font-semibold text-[var(--text-primary)]">
              {fmtCurrency(totalInitial)}
            </span>{' '}
            →{' '}
            {citicTrack?.transferredToCash
              ? tr(lang, '当前持有现值', '當前持有現值', 'Current Holdings')
              : tr(lang, '当前在途现值', '當前在途現值', 'Active Value')}{' '}
            <span className="num font-semibold text-[var(--text-primary)]">
              {fmtCurrency(totalInTransit)}
            </span>
            {totalRetainedAll > 0 && (
              <>
                {' '}
                + {tr(lang, '累计已落袋净分红', '累計已落袋淨分紅', 'Cumulative Realized')}{' '}
                <span className="num font-semibold text-[var(--up)]">
                  {fmtCurrency(totalRetainedAll)}
                </span>
              </>
            )}{' '}
            = {tr(lang, '实际总留存', '實際總留存', 'Total Retained')}{' '}
            <span className="num font-bold text-[var(--text-primary)]">
              {fmtCurrency(totalRemainingAll)}
            </span>
          </span>
          <span
            className="num font-semibold"
            style={{ color: totalNetPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
          >
            {tr(lang, '实盘综合损益', '實盤綜合損益', 'Combined Live P&L')}{' '}
            {totalNetPnl >= 0 ? '+' : ''}
            {fmtCurrency(totalNetPnl)} ({fmtSignedPct(totalNetReturn)})
          </span>
        </div>

        {isProtected && (
          <div className="flex items-start gap-2 border-t border-[var(--border-subtle)] pt-2 text-[0.74rem] text-[var(--up)]">
            <ShieldCheck size={14} className="mt-0.5 shrink-0" />
            <span>
              {lang === 'en' ? (
                <>
                  Above reflects the actual underlying strategy performance. Under your
                  principal-protected agreement, your{' '}
                  <strong className="num">{fmtCurrency(totalInitial)}</strong> principal and{' '}
                  <strong className="num">{(investor.fixedRate! * 100).toFixed(2)}%</strong> fixed
                  annual interest remain fully guaranteed regardless of underlying drawdowns.
                </>
              ) : lang === 'zh-hant' ? (
                <>
                  以上為底層實盤資金的實際運作與留存實況，依據保本固息協議，您的{' '}
                  <strong className="num">{fmtCurrency(totalInitial)}</strong> 本金及年化{' '}
                  <strong className="num">{(investor.fixedRate! * 100).toFixed(2)}%</strong>{' '}
                  應計利息仍按約定全額保障兌付，不受底層實盤浮虧影響。
                </>
              ) : (
                <>
                  以上为底层实盘资金的实际运作与留存实况，依据保本固息协议，您的{' '}
                  <strong className="num">{fmtCurrency(totalInitial)}</strong> 本金及年化{' '}
                  <strong className="num">{(investor.fixedRate! * 100).toFixed(2)}%</strong>{' '}
                  应计利息仍按约定全额保障兑付，不受底层实盘浮亏影响。
                </>
              )}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
