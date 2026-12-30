import { ArrowRight, RefreshCw } from 'lucide-react';
import {
  computeProductAnalytics,
  fmtCurrency,
  fmtCurrencyCompact,
  fmtSignedPct,
  type InvestorPositionSummary,
} from '../core/finance';
import type { ProductV2, ProfitRecord } from '../core/schema';
import type { I18nKey, Lang } from '../i18n/dict';
import { localizePlatformName, localizeProductName, tr } from '../i18n/localize';

interface StrategyTransitionFlowProps {
  products: ProductV2[];
  profitRecords: ProfitRecord[];
  /** 若在单个投资者视角下，传入其持仓明细以按比例显示该投资人的换仓流转金额 */
  investorPositions?: InvestorPositionSummary[];
  lang: Lang;
  t: (key: I18nKey) => string;
}

export function StrategyTransitionFlow({
  products,
  profitRecords,
  investorPositions,
  lang,
  t,
}: StrategyTransitionFlowProps) {
  const sourceProducts = products.filter((p) => !p.demo && p.transition?.targetProductId);
  if (sourceProducts.length === 0) return null;

  const groups = new Map<string, ProductV2[]>();
  for (const sp of sourceProducts) {
    const tid = sp.transition!.targetProductId;
    const arr = groups.get(tid) || [];
    arr.push(sp);
    groups.set(tid, arr);
  }

  const posMap = investorPositions
    ? new Map(investorPositions.map((p) => [p.productId, p]))
    : null;

  return (
    <section className="kh-card p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <RefreshCw size={15} className="text-[var(--brand)] shrink-0" />
            <h2 className="kh-section-title">{t('rotationFlowTitle')}</h2>
          </div>
          <p className="kh-section-sub">{t('rotationFlowSub')}</p>
        </div>
      </div>

      <div className="flex flex-col gap-5">
        {Array.from(groups.entries()).map(([targetId, sources]) => {
          const targetProd = products.find((p) => p.id === targetId);
          if (!targetProd) return null;

          const targetPa = computeProductAnalytics(targetProd, profitRecords);
          const targetInvPos = posMap?.get(targetId);

          const relevantSources = posMap ? sources.filter((sp) => posMap.has(sp.id)) : sources;
          if (relevantSources.length === 0) return null;

          const isCashTarget = targetProd.category === 'cash' || targetProd.excludeFromRiskTotal;

          const sourceItems = relevantSources.map((sp) => {
            const pa = computeProductAnalytics(sp, profitRecords);
            const tr = sp.transition!;
            const invPos = posMap?.get(sp.id);

            const isMultiPhase = sp.phases.length >= 2;
            const lastPhase = isMultiPhase
              ? [...sp.phases]
                  .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''))
                  .at(-1)
              : null;
            const multiPhaseScale =
              isMultiPhase && invPos && targetInvPos && tr.amount > 0
                ? Math.min(1, targetInvPos.costBasis / tr.amount)
                : 1;

            const transferred = isMultiPhase
              ? tr.amount * multiPhaseScale
              : invPos
                ? invPos.totalRedeemedAmount
                : tr.amount;
            const originalPrincipal =
              isMultiPhase && lastPhase?.ownerPrincipal
                ? lastPhase.ownerPrincipal * multiPhaseScale
                : invPos
                  ? invPos.totalSubscribedCost
                  : pa.basePrincipal;
            const remainingValue = invPos ? invPos.marketValue : pa.latestValue;
            const totalPnl = isMultiPhase
              ? transferred + remainingValue - originalPrincipal
              : invPos
                ? invPos.totalPnl
                : pa.totalPnl;
            const simpleRet = originalPrincipal > 0 ? totalPnl / originalPrincipal : pa.simpleReturn;

            return {
              product: sp,
              analytics: pa,
              tr,
              isMultiPhase,
              transferred,
              originalPrincipal,
              remainingValue,
              combinedValue: remainingValue + transferred,
              totalPnl,
              simpleRet,
            };
          });

          const totalRotated = sourceItems.reduce((s, item) => s + item.transferred, 0);
          const targetNetCapital = targetInvPos ? targetInvPos.costBasis : targetPa.netInvested;
          const targetMarketVal = targetInvPos ? targetInvPos.marketValue : targetPa.latestValue;
          const shareOfTarget =
            targetNetCapital > 0 ? Math.min(100, (totalRotated / targetNetCapital) * 100) : 0;

          return (
            <div
              key={targetId}
              className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[1.25fr_auto_0.95fr]"
            >
              {/* 左侧：退出与减仓源策略 */}
              <div className="flex flex-col divide-y divide-[var(--border-subtle)] rounded-[12px] border border-[var(--border)] bg-[var(--surface-2)] overflow-hidden kh-squircle">
                {sourceItems.map((item) => {
                  const isClosed = item.product.status === 'closed';
                  return (
                    <div key={item.product.id} className="p-4 flex flex-col gap-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-[0.88rem] font-bold text-[var(--text-primary)]">
                            {localizePlatformName(item.product.platform, lang)} ·{' '}
                            {localizeProductName(item.product.name, lang)}
                          </span>
                          <span
                            className="kh-status-dot"
                            style={{ color: isClosed ? 'var(--down)' : 'var(--warn)' }}
                          >
                            {isClosed ? t('statusClosed') : t('statusWindingDown')}
                          </span>
                        </div>
                        <span className="num text-[0.72rem] text-[var(--text-tertiary)]">
                          {isClosed
                            ? `${t('closedDateLabel')} ${item.product.closedAt || item.tr.date}`
                            : tr(
                                lang,
                                `${item.tr.tranches.length} 笔转出`,
                                `${item.tr.tranches.length} 筆轉出`,
                                `${item.tr.tranches.length} tranches`
                              )}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 text-xs">
                        <div className="min-w-0">
                          <div className="text-[0.7rem] text-[var(--text-tertiary)] leading-snug">
                            {item.isMultiPhase
                              ? tr(lang, '阶段三本金', '階段三本金', 'Phase 3 Capital')
                              : t('costBasis')}
                          </div>
                          <div className="num mt-0.5 font-semibold text-[var(--text-primary)]">
                            {fmtCurrencyCompact(item.originalPrincipal, lang)}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-[0.7rem] text-[var(--text-tertiary)] leading-snug">
                            {t('transferredOutLabel')}
                          </div>
                          <div className="num mt-0.5 font-bold text-[var(--brand)]">
                            {fmtCurrencyCompact(item.transferred, lang)}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-[0.7rem] text-[var(--text-tertiary)] leading-snug">
                            {isClosed ? t('marketValue') : t('tailPositionLabel')}
                          </div>
                          <div className="num mt-0.5 font-semibold text-[var(--text-primary)]">
                            {fmtCurrency(item.remainingValue)}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-[0.7rem] text-[var(--text-tertiary)] leading-snug">
                            {isClosed ? t('realizedPnlLabel') : t('totalPnl')}
                          </div>
                          <div
                            className="num mt-0.5 font-semibold"
                            style={{ color: item.totalPnl >= 0 ? 'var(--up)' : 'var(--down)' }}
                          >
                            {item.totalPnl >= 0 ? '+' : ''}
                            {fmtCurrencyCompact(item.totalPnl, lang)}
                            <span className="ml-1 inline-block text-[0.7rem] opacity-85">
                              ({fmtSignedPct(item.simpleRet)})
                            </span>
                          </div>
                        </div>
                      </div>

                      {!isClosed && (
                        <div className="text-[0.72rem] text-[var(--text-tertiary)]">
                          {t('valueInclTransferred')}{' '}
                          <span className="num font-semibold text-[var(--text-secondary)]">
                            {fmtCurrency(item.combinedValue)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 中间：流转桥接 */}
              <div className="flex flex-row items-center justify-center gap-2 lg:flex-col lg:px-1">
                <div className="hidden lg:block h-8 w-px bg-[var(--border)]" />
                <div className="kh-squircle flex items-center gap-1.5 rounded-[10px] border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3 py-2 text-xs font-semibold text-[var(--brand)]">
                  <span>{t('rotationTotalInflow')}</span>
                  <span className="num font-bold">{fmtCurrencyCompact(totalRotated, lang)}</span>
                  <ArrowRight size={13} className="shrink-0 rotate-90 lg:rotate-0" />
                </div>
                <div className="hidden lg:block h-8 w-px bg-[var(--border)]" />
              </div>

              {/* 右侧：承接目标策略 */}
              <div
                className="kh-squircle flex flex-col justify-between gap-4 rounded-[12px] border p-4 sm:p-5 bg-[var(--surface)]"
                style={{
                  borderColor: 'var(--brand-border)',
                  borderTopWidth: '2px',
                  borderTopColor: 'var(--brand)',
                }}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[0.92rem] font-bold text-[var(--text-primary)]">
                      {localizePlatformName(targetProd.platform, lang)} ·{' '}
                      {localizeProductName(targetProd.name, lang)}
                    </span>
                    <span
                      className="kh-status-dot"
                      style={{ color: isCashTarget ? 'var(--brand)' : 'var(--up)' }}
                    >
                      {isCashTarget
                        ? tr(lang, '现金备用留存', '現金備用留存', 'Cash Reserve')
                        : t('rotationTargetBadge')}
                    </span>
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {isCashTarget
                      ? tr(
                          lang,
                          `由期货账户结清转入 ${fmtCurrencyCompact(totalRotated, lang)}（含银期转出至银行与保本补款），当前作为银行现金备用金留存待机，不计入风险波动。`,
                          `由期貨帳戶結清轉入 ${fmtCurrencyCompact(totalRotated, lang)}（含銀期轉出至銀行與保本補款），目前作為銀行現金備用金留存待機，不計入風險波動。`,
                          `Received ${fmtCurrencyCompact(totalRotated, lang)} from futures settlement (bank withdrawal plus principal guarantee top-up), held in bank cash reserve outside risk volatility.`
                        )
                      : posMap
                        ? tr(
                            lang,
                            `${t('rotationFundedBy')} ${fmtCurrencyCompact(totalRotated, lang)}，开启宽基期货新策略配置。`,
                            `${t('rotationFundedBy')} ${fmtCurrencyCompact(totalRotated, lang)}，開啟寬基期貨新策略配置。`,
                            `${t('rotationFundedBy')} ${fmtCurrencyCompact(totalRotated, lang)}, deploying capital into the index futures mandate.`
                          )
                        : tr(
                            lang,
                            `${t('rotationFundedBy')} ${fmtCurrencyCompact(totalRotated, lang)}（占净投入 ${shareOfTarget.toFixed(1)}%），承接原基金与股票仓位资金。`,
                            `${t('rotationFundedBy')} ${fmtCurrencyCompact(totalRotated, lang)}（占淨投入 ${shareOfTarget.toFixed(1)}%），承接原基金與股票倉位資金。`,
                            `${t('rotationFundedBy')} ${fmtCurrencyCompact(totalRotated, lang)} (${shareOfTarget.toFixed(1)}% of net capital), consolidating capital from prior fund and equity sleeves.`
                          )}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-3.5 text-xs">
                  <div>
                    <div className="text-[0.7rem] text-[var(--text-tertiary)]">
                      {isCashTarget
                        ? tr(lang, '转入金额', '轉入金額', 'Transferred In')
                        : posMap
                          ? t('costBasis')
                          : t('investedCapital')}
                    </div>
                    <div className="num mt-0.5 text-[0.9rem] font-bold text-[var(--text-primary)]">
                      {fmtCurrencyCompact(targetNetCapital, lang)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[0.7rem] text-[var(--text-tertiary)]">
                      {isCashTarget
                        ? tr(lang, '备用金余额', '備用金餘額', 'Cash Balance')
                        : t('marketValue')}
                    </div>
                    <div className="num mt-0.5 text-[0.9rem] font-bold text-[var(--text-primary)]">
                      {fmtCurrencyCompact(targetMarketVal, lang)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[0.7rem] text-[var(--text-tertiary)]">
                      {t('snapshotLabel')}
                    </div>
                    <div className="num mt-0.5 text-xs font-medium text-[var(--text-secondary)]">
                      {targetPa.latestValueDate || '-'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[0.7rem] text-[var(--text-tertiary)]">{t('status')}</div>
                    <div className="mt-0.5">
                      <span className="kh-status-dot text-[var(--up)]">{t('statusActive')}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
