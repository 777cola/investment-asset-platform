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

interface CapitalJourneyCardProps {
  investor: InvestorV2;
  analytics: InvestorAnalytics;
  products: ProductV2[];
  profitRecords: ProfitRecord[];
  commissionRecords: CommissionRecord[];
  lang: Lang;
}

const CITIC_ID = 'NEW-1776613360355';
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

  const cmbPos = posById.get(CMB_ID);
  const emPos = posById.get(EASTMONEY_ID);
  const ztPos = posById.get(ZHONGTAI_ID);
  const ztPa = paMap.get(ZHONGTAI_ID);

  // ── 路径一：中信期货大宗商品三阶段拆解（仅对持有中信期货的投资者显示，如 002 妈妈与 007 总览） ──
  const hasCiticTrack = Boolean(
    citicPos &&
      citicProd &&
      citicPa &&
      (citicPos.totalSubscribedCost > 0 || citicPos.marketValue > 0)
  );

  const citicTrack = (() => {
    if (!hasCiticTrack || !citicPos || !citicProd || !citicPa) return null;
    const scale =
      isAggregate || citicPa.currentPhaseInvested <= 0
        ? 1
        : Math.min(1, citicPos.costBasis / citicPa.currentPhaseInvested);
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
    const currentValue = citicPos.marketValue;
    const totalRetained = bd.allCycleRetained;
    const totalRemaining = currentValue + totalRetained;
    const netPnl = totalRemaining - initialPrincipal;
    const netReturn = initialPrincipal > 0 ? netPnl / initialPrincipal : 0;

    return {
      initialPrincipal,
      shareOfTotal: analytics.netInvested > 0 ? initialPrincipal / analytics.netInvested : 0,
      currentValue,
      currentCost: citicPos.costBasis,
      currentRetained: bd.currentRetained,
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
        principal: (ph2.phase?.ownerPrincipal ?? 1500000) * scale,
        endValue: bd.priorAccountEndValue,
        accountLoss: bd.priorAccountLoss,
        extracted: ph2.extractedProfit * scale,
        commission: ph2.managerCommission * scale,
        retained: ph2.ownerRetained * scale,
      },
      ph3: {
        cost: bd.currentInvested,
        managerMargin: (ph3.phase?.managerMargin ?? 0) * scale,
        compensation: (ph3.phase?.compensationReceived ?? 0) * scale,
        currentValue,
        extracted: ph3.extractedProfit * scale,
        commission: ph3.managerCommission * scale,
        retained: ph3.ownerRetained * scale,
        combinedPnl: bd.currentCombinedPnl,
        combinedReturn: bd.currentCombinedReturn,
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
    initialBreakdownParts.push(`中信期货 ${fmtCurrencyCompact(citicTrack.initialPrincipal, lang)}`);
  }
  if (rotationTrack) {
    initialBreakdownParts.push(
      `股基换仓 ${fmtCurrencyCompact(rotationTrack.initialPrincipal, lang)}`
    );
  }

  const inTransitParts: string[] = [];
  if (citicTrack && citicTrack.currentValue > 0) {
    inTransitParts.push(`中信 ${fmtCurrencyCompact(citicTrack.currentValue, lang)}`);
  }
  if (rotationTrack && rotationTrack.zt.val > 0) {
    inTransitParts.push(`中泰 ${fmtCurrencyCompact(rotationTrack.zt.val, lang)}`);
  }
  if (rotationTrack && rotationTrack.em.tail > 0) {
    inTransitParts.push(`股票尾仓 ${fmtCurrencyCompact(rotationTrack.em.tail, lang)}`);
  }

  const trackNumberA = citicTrack ? '路径一' : '';
  const trackNumberB = citicTrack ? '路径二' : '主路径';

  return (
    <section className="kh-card p-5 sm:p-6 flex flex-col gap-5">
      {/* 模块头部 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[var(--brand)]" />
            <h2 className="text-[0.98rem] font-extrabold tracking-tight text-[var(--text-primary)]">
              实际资金运作去向与当前留存全览
            </h2>
            <span className="kh-squircle rounded-[6px] bg-[var(--surface-2)] px-2 py-0.5 text-[0.7rem] font-semibold text-[var(--text-secondary)]">
              实盘账本溯源
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-tertiary)]">
            {isProtected
              ? `按实际投入的 ${fmtCurrency(totalInitial)} 逐阶段拆解每笔资金的投向、盈亏变动与当前剩余资产，保本协议权益仍按约定全额保障`
              : `按实际投入的 ${fmtCurrency(totalInitial)} 逐阶段梳理各策略的投入、换仓损益、已落袋分红与当前剩余资产`}
          </p>
        </div>

        <span className="num text-xs text-[var(--text-tertiary)]">
          核算基准日{' '}
          <strong className="font-semibold text-[var(--text-secondary)]">
            {analytics.latestUpdateDate || '-'}
          </strong>
        </span>
      </div>

      {/* 顶部 4 栏总览收口条 */}
      <div className="kh-squircle grid grid-cols-1 divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)]/65 sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
        <div className="p-4 sm:border-b sm:border-r xl:border-b-0 xl:border-r-0 border-[var(--border-subtle)]">
          <div className="kh-label">实际投入本金</div>
          <div className="num mt-1.5 text-[1.35rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
            {fmtCurrency(totalInitial)}
          </div>
          <div className="num mt-1.5 text-[0.72rem] text-[var(--text-tertiary)]">
            {initialBreakdownParts.join(' + ')}
          </div>
        </div>

        <div className="p-4 sm:border-b xl:border-b-0 border-[var(--border-subtle)]">
          <div className="kh-label">当前在途账户现值</div>
          <div className="num mt-1.5 text-[1.35rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
            {fmtCurrency(totalInTransit)}
          </div>
          <div className="num mt-1.5 text-[0.72rem] text-[var(--text-tertiary)]">
            {inTransitParts.join(' + ') || '-'}
          </div>
        </div>

        {totalRetainedAll > 0 && citicTrack ? (
          <div className="p-4 sm:border-r xl:border-r-0 border-[var(--border-subtle)]">
            <div className="kh-label">累计已落袋净分红</div>
            <div className="num mt-1.5 text-[1.35rem] font-extrabold tracking-[-0.02em] text-[var(--up)] leading-none">
              +{fmtCurrency(totalRetainedAll)}
            </div>
            <div className="num mt-1.5 text-[0.72rem] text-[var(--text-tertiary)]">
              前序阶段 +{fmtCurrencyCompact(citicTrack.priorRetained, lang)} · 本期阶段三 +
              {fmtCurrencyCompact(citicTrack.currentRetained, lang)}
            </div>
          </div>
        ) : (
          <div className="p-4 sm:border-r xl:border-r-0 border-[var(--border-subtle)]">
            <div className="kh-label">第一阶段股基换仓损益</div>
            <div
              className="num mt-1.5 text-[1.35rem] font-extrabold tracking-[-0.02em] leading-none"
              style={{ color: stage1RotationLoss >= 0 ? 'var(--up)' : 'var(--down)' }}
            >
              {stage1RotationLoss >= 0 ? '+' : ''}
              {fmtCurrency(stage1RotationLoss)}
            </div>
            <div className="num mt-1.5 text-[0.72rem] text-[var(--text-tertiary)]">
              招行清盘 {fmtCurrency(rotationTrack?.cmb.pnl ?? 0)} · 东财股票{' '}
              {fmtCurrency(rotationTrack?.em.pnl ?? 0)}
            </div>
          </div>
        )}

        <div className="p-4 bg-[var(--brand-soft)]/45">
          <div className="kh-label text-[var(--brand)]">
            实际总留存资产{totalRetainedAll > 0 ? '（含已落袋）' : ''}
          </div>
          <div className="num mt-1.5 text-[1.35rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-none">
            {fmtCurrency(totalRemainingAll)}
          </div>
          <div
            className="num mt-1.5 text-[0.72rem] font-semibold"
            style={{ color: totalNetPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
          >
            较原投 {totalNetPnl >= 0 ? '+' : ''}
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
                  中信期货 · 大宗商品期货
                </span>
                <span className="num text-xs text-[var(--text-tertiary)]">
                  初始投入 {fmtCurrency(citicTrack.initialPrincipal)}（占总本金{' '}
                  {(citicTrack.shareOfTotal * 100).toFixed(1)}%）
                </span>
              </div>
              <div className="num flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[var(--text-tertiary)]">
                  在途{' '}
                  <strong className="text-[var(--text-primary)]">
                    {fmtCurrency(citicTrack.currentValue)}
                  </strong>
                </span>
                <span className="text-[var(--text-tertiary)]">+</span>
                <span className="font-semibold text-[var(--up)]">
                  已落袋 {fmtCurrency(citicTrack.totalRetained)}
                </span>
                <span className="text-[var(--text-tertiary)]">=</span>
                <span className="font-bold text-[var(--text-primary)]">
                  本路径留存 {fmtCurrency(citicTrack.totalRemaining)}
                </span>
                <span
                  className="text-[0.72rem] font-semibold"
                  style={{ color: citicTrack.netPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
                >
                  ({fmtSignedPct(citicTrack.netReturn)})
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 p-4 lg:grid-cols-3">
              {/* 阶段一 */}
              <div className="kh-squircle flex flex-col justify-between gap-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--surface-2)]/40 p-3.5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      阶段一 · 50 万试运行
                    </span>
                    <span className="num text-[0.68rem] text-[var(--text-tertiary)]">
                      3/10 – 3/27
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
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
                  </p>
                </div>
                <div className="num border-t border-[var(--border-subtle)] pt-2 text-[0.72rem] flex flex-wrap items-baseline justify-between gap-1">
                  <span className="text-[var(--text-tertiary)]">
                    提取 {fmtCurrency(citicTrack.ph1.extracted)} · 分成 -
                    {fmtCurrency(citicTrack.ph1.commission)}
                  </span>
                  <span className="font-bold text-[var(--up)]">
                    净落袋 +{fmtCurrency(citicTrack.ph1.retained)}
                  </span>
                </div>
              </div>

              {/* 阶段二 */}
              <div className="kh-squircle flex flex-col justify-between gap-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--surface-2)]/40 p-3.5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      阶段二 · 150 万扩仓运行
                    </span>
                    <span className="num text-[0.68rem] text-[var(--text-tertiary)]">
                      3/30 – 10/28
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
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
                  </p>
                </div>
                <div className="num border-t border-[var(--border-subtle)] pt-2 text-[0.72rem] flex flex-wrap items-baseline justify-between gap-1">
                  <span className="text-[var(--text-tertiary)]">
                    前序两阶段分红 +{fmtCurrency(citicTrack.priorRetained)}
                  </span>
                  <span className="font-semibold text-[var(--down)]">
                    计入分红净损益 {fmtCurrency(citicTrack.bd.priorNetPnlWithDiv)}
                  </span>
                </div>
              </div>

              {/* 阶段三（当前） */}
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
                      阶段三 · 43 万保本五五分（当前）
                    </span>
                    <span className="num text-[0.68rem] text-[var(--text-tertiary)]">11/09 起</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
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
                    {fmtCurrencyCompact(citicTrack.ph3.compensation, lang)}，当前在途现值{' '}
                    <span className="num font-bold text-[var(--text-primary)]">
                      {fmtCurrency(citicTrack.ph3.currentValue)}
                    </span>
                    。
                  </p>
                </div>
                <div className="num border-t border-[var(--border-subtle)] pt-2 text-[0.72rem] flex flex-wrap items-baseline justify-between gap-1">
                  <span className="text-[var(--text-secondary)]">
                    在途 {fmtCurrency(citicTrack.ph3.currentValue)} + 落袋{' '}
                    {fmtCurrency(citicTrack.ph3.retained)}
                  </span>
                  <span className="font-bold text-[var(--up)]">
                    本期净赚 +{fmtCurrency(citicTrack.ph3.combinedPnl)} (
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
                  基金与股票配置 → 换仓中泰期货（宽基期货）
                </span>
                <span className="num text-xs text-[var(--text-tertiary)]">
                  初始投入 {fmtCurrency(rotationTrack.initialPrincipal)}（占总本金{' '}
                  {(rotationTrack.shareOfTotal * 100).toFixed(1)}%）
                </span>
              </div>
              <div className="num flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[var(--text-tertiary)]">
                  中泰在途{' '}
                  <strong className="text-[var(--text-primary)]">
                    {fmtCurrency(rotationTrack.zt.val)}
                  </strong>
                </span>
                {rotationTrack.em.tail > 0 && (
                  <>
                    <span className="text-[var(--text-tertiary)]">+</span>
                    <span className="text-[var(--text-tertiary)]">
                      股票尾仓{' '}
                      <strong className="text-[var(--text-primary)]">
                        {fmtCurrency(rotationTrack.em.tail)}
                      </strong>
                    </span>
                  </>
                )}
                <span className="text-[var(--text-tertiary)]">=</span>
                <span className="font-bold text-[var(--text-primary)]">
                  本路径留存 {fmtCurrency(rotationTrack.totalRemaining)}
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
                    第一阶段 · 基金与股票各投一半
                  </span>
                  <span className="num text-[0.68rem] text-[var(--text-tertiary)]">
                    合计 {fmtCurrency(rotationTrack.initialPrincipal)}
                  </span>
                </div>

                <div className="flex flex-col divide-y divide-[var(--border-subtle)] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--surface)]/80 px-3">
                  {rotationTrack.cmb.present && (
                    <div className="py-2 flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-[var(--text-primary)]">
                          招商银行 · 基金
                        </span>
                        <span className="ml-1.5 text-[0.7rem] text-[var(--text-tertiary)]">
                          初始 {fmtCurrency(rotationTrack.cmb.initial)} → 11/27 清盘转出{' '}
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
                          东方财富 · 股票
                        </span>
                        <span className="ml-1.5 text-[0.7rem] text-[var(--text-tertiary)]">
                          初始 {fmtCurrency(rotationTrack.em.initial)} → 减仓转出{' '}
                          <span className="num font-semibold text-[var(--brand)]">
                            {fmtCurrency(rotationTrack.em.transferred)}
                          </span>{' '}
                          + 尾仓{' '}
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
                    换仓转入中泰期货{' '}
                    <strong className="text-[var(--brand)]">
                      {fmtCurrency(rotationTrack.rotatedToZt)}
                    </strong>
                  </span>
                  {rotationTrack.em.tail > 0 && (
                    <span>
                      另留股票尾仓{' '}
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
                      第二阶段 · 中泰期货宽基期货（当前）
                    </span>
                    <span className="num text-[0.68rem] text-[var(--text-tertiary)]">
                      9/18 起主力运行
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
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
                  </p>
                </div>

                <div className="num border-t border-[var(--border-subtle)] pt-2 text-[0.72rem] flex flex-wrap items-baseline justify-between gap-1">
                  <span className="text-[var(--text-secondary)]">
                    中泰 {fmtCurrency(rotationTrack.zt.val)}
                    {rotationTrack.em.tail > 0
                      ? ` + 尾仓 ${fmtCurrency(rotationTrack.em.tail)}`
                      : ''}
                  </span>
                  <span className="font-bold text-[var(--text-primary)]">
                    剩余 {fmtCurrency(rotationTrack.totalRemaining)}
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
            <strong className="text-[var(--text-primary)]">总账收口：</strong>
            实际投入{' '}
            <span className="num font-semibold text-[var(--text-primary)]">
              {fmtCurrency(totalInitial)}
            </span>{' '}
            → 当前在途现值{' '}
            <span className="num font-semibold text-[var(--text-primary)]">
              {fmtCurrency(totalInTransit)}
            </span>
            {totalRetainedAll > 0 && (
              <>
                {' '}
                + 累计已落袋净分红{' '}
                <span className="num font-semibold text-[var(--up)]">
                  {fmtCurrency(totalRetainedAll)}
                </span>
              </>
            )}{' '}
            = 实际总留存{' '}
            <span className="num font-bold text-[var(--text-primary)]">
              {fmtCurrency(totalRemainingAll)}
            </span>
          </span>
          <span
            className="num font-semibold"
            style={{ color: totalNetPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
          >
            实盘综合损益 {totalNetPnl >= 0 ? '+' : ''}
            {fmtCurrency(totalNetPnl)} ({fmtSignedPct(totalNetReturn)})
          </span>
        </div>

        {isProtected && (
          <div className="flex items-start gap-2 border-t border-[var(--border-subtle)] pt-2 text-[0.74rem] text-[var(--up)]">
            <ShieldCheck size={14} className="mt-0.5 shrink-0" />
            <span>
              以上为底层实盘资金的实际运作与留存实况，依据保本固息协议，您的{' '}
              <strong className="num">{fmtCurrency(totalInitial)}</strong> 本金及年化{' '}
              <strong className="num">{(investor.fixedRate! * 100).toFixed(2)}%</strong>{' '}
              应计利息仍按约定全额保障兑付，不受底层实盘浮亏影响。
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
