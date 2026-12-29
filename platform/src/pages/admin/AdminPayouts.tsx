import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  computeSegmentedInterest,
  fmtCurrency,
  fmtCurrencyCompact,
  fmtCurrencyExact,
  todayIso,
  visibleRealProducts,
} from '../../core/finance';
import { generateUniqueId } from '../../core/storage';
import type { PlatformDataV2 } from '../../core/schema';
import type { I18nKey, Lang } from '../../i18n/dict';
import {
  localizeInvestorName,
  localizeManagerName,
  localizePhaseLabel,
  localizePhaseShortLabel,
  localizePlatformName,
  localizeProductName,
  tr,
} from '../../i18n/localize';

interface AdminPayoutsProps {
  data: PlatformDataV2;
  onUpdateData: (updater: (prev: PlatformDataV2) => PlatformDataV2, message?: string) => void;
  lang: Lang;
  t: (key: I18nKey) => string;
}

export function AdminPayouts({ data, onUpdateData, lang, t }: AdminPayoutsProps) {
  const [tab, setTab] = useState<'interest' | 'commission'>('interest');

  const realInvestors = useMemo(() => data.investors.filter((i) => !i.demo), [data.investors]);
  const [intInvestorId, setIntInvestorId] = useState<string>(realInvestors[0]?.id || '');
  const [intDate, setIntDate] = useState(todayIso());
  const [intPlatform, setIntPlatform] = useState('银行转账');
  const [intAmount, setIntAmount] = useState('');
  const [intNote, setIntNote] = useState('');

  const realProducts = useMemo(
    () =>
      visibleRealProducts(data.products).filter(
        (p) => !p.excludeFromRiskTotal && p.category !== 'cash'
      ),
    [data.products]
  );

  const managers = data.settings.managers.length ? data.settings.managers : ['黄斐斐'];
  const [comManager, setComManager] = useState<string>(managers[0]);
  const [newManagerName, setNewManagerName] = useState('');
  const [comDate, setComDate] = useState(todayIso());
  const [comPlatform, setComPlatform] = useState('银行转账');
  const [comAmount, setComAmount] = useState('');
  const [comNote, setComNote] = useState('');
  const [comProductId, setComProductId] = useState<string>('');
  const [comPhaseId, setComPhaseId] = useState<string>('');

  const selectedComProduct = useMemo(
    () => realProducts.find((p) => p.id === comProductId) || null,
    [realProducts, comProductId]
  );

  const totalInterest = data.interestRecords.reduce((s, r) => s + r.amount, 0);
  const totalCommission = data.commissionRecords.reduce((s, r) => s + r.amount, 0);

  const interestSummaryRows = useMemo(
    () =>
      realInvestors
        .filter((inv) => inv.fixedRate != null && inv.fixedRate > 0)
        .map((inv) => {
          const recs = data.interestRecords.filter((r) => r.investorId === inv.id);
          const seg = computeSegmentedInterest(
            inv.fundFlow,
            inv.fixedRate,
            recs,
            data.snapshotDate || todayIso()
          );
          return { inv, seg };
        }),
    [realInvestors, data.interestRecords, data.snapshotDate]
  );

  const handleAddInterest = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(intAmount);
    if (!intInvestorId || !intDate || !intPlatform.trim() || !Number.isFinite(amt) || amt <= 0) {
      return;
    }
    onUpdateData(
      (prev) => ({
        ...prev,
        interestRecords: [
          ...prev.interestRecords,
          {
            id: generateUniqueId('INT'),
            investorId: intInvestorId,
            date: intDate,
            platform: intPlatform.trim(),
            amount: amt,
            note: intNote.trim(),
          },
        ],
      }),
      tr(lang, '已添加利息发放记录', '已新增利息發放紀錄', 'Interest payout recorded')
    );
    setIntAmount('');
    setIntNote('');
  };

  const handleAddCommission = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(comAmount);
    const mgr = newManagerName.trim() || comManager;
    if (!mgr || !comDate || !comPlatform.trim() || !Number.isFinite(amt) || amt <= 0) return;

    onUpdateData(
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          managers: Array.from(new Set([...prev.settings.managers, mgr])),
        },
        commissionRecords: [
          ...prev.commissionRecords,
          {
            id: generateUniqueId('COM'),
            managerName: mgr,
            date: comDate,
            platform: comPlatform.trim(),
            amount: amt,
            note: comNote.trim(),
            ...(comProductId ? { productId: comProductId } : {}),
            ...(comPhaseId ? { phaseId: comPhaseId } : {}),
          },
        ],
      }),
      tr(lang, '已添加佣金发放记录', '已新增佣金發放紀錄', 'Commission payout recorded')
    );
    if (newManagerName.trim()) {
      setComManager(newManagerName.trim());
      setNewManagerName('');
    }
    setComAmount('');
    setComNote('');
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-[1.35rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-tight">
          {t('navAdminPayouts')}
        </h1>
        <div className="kh-segmented">
          <button
            type="button"
            onClick={() => setTab('interest')}
            className={`kh-segmented-btn ${tab === 'interest' ? 'is-active' : ''}`}
          >
            {t('interestPayoutTab')}
          </button>
          <button
            type="button"
            onClick={() => setTab('commission')}
            className={`kh-segmented-btn ${tab === 'commission' ? 'is-active' : ''}`}
          >
            {t('commissionPayoutTab')}
          </button>
        </div>
      </div>

      {tab === 'interest' ? (
        <>
          {/* 固息投资者应付 / 已付 / 差额总览 */}
          {interestSummaryRows.length > 0 && (
            <section className="kh-card p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  {tr(
                    lang,
                    `固定利率投资人应计与已发核对（截至 ${data.snapshotDate}）`,
                    `固定利率投資人應計與已發核對（截至 ${data.snapshotDate}）`,
                    `Fixed-Rate Accrued vs. Paid Reconciliation (as of ${data.snapshotDate})`
                  )}
                </h2>
                <span className="num text-xs font-semibold text-[var(--up)]">
                  {t('paidInterest')}: {fmtCurrencyCompact(totalInterest, lang)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="kh-table">
                  <thead>
                    <tr>
                      <th>{tr(lang, '投资人', '投資人', 'Investor')}</th>
                      <th className="text-right">{t('fixedRate')}</th>
                      <th className="text-right">{t('accruedInterest')}</th>
                      <th className="text-right">{t('paidInterest')}</th>
                      <th className="text-right">{t('unpaidInterest')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {interestSummaryRows.map(({ inv, seg }) => (
                      <tr key={inv.id}>
                        <td className="font-semibold">
                          {localizeInvestorName(inv.name, lang)}{' '}
                          <span className="num text-xs text-[var(--text-tertiary)]">#{inv.id}</span>
                        </td>
                        <td className="num text-right">{((inv.fixedRate || 0) * 100).toFixed(2)}%</td>
                        <td className="num text-right">{fmtCurrencyExact(seg.totalAccrued)}</td>
                        <td className="num text-right text-[var(--up)]">
                          {fmtCurrencyExact(seg.totalPaid)}
                        </td>
                        <td
                          className="num text-right font-bold"
                          style={{ color: seg.unpaidBalance > 0 ? 'var(--orange-500)' : 'var(--up)' }}
                        >
                          {fmtCurrencyExact(seg.unpaidBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 录入表单 + 历史表 */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[0.85fr_1.15fr] items-start">
            <form onSubmit={handleAddInterest} className="kh-card p-5 flex flex-col gap-3.5">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                {tr(lang, '录入利息发放', '錄入利息發放', 'Record Interest Payout')}
              </h3>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {tr(lang, '投资人', '投資人', 'Investor')}
                </label>
                <select
                  className="kh-input"
                  value={intInvestorId}
                  onChange={(e) => setIntInvestorId(e.target.value)}
                  required
                >
                  {realInvestors.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {localizeInvestorName(inv.name, lang)} (#{inv.id})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    {t('date')}
                  </label>
                  <input
                    type="date"
                    className="kh-input num"
                    value={intDate}
                    onChange={(e) => setIntDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    {t('amount')} (¥)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    className="kh-input num"
                    value={intAmount}
                    onChange={(e) => setIntAmount(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t('platform')}
                </label>
                <input
                  type="text"
                  className="kh-input"
                  value={intPlatform}
                  onChange={(e) => setIntPlatform(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t('note')}
                </label>
                <input
                  type="text"
                  className="kh-input"
                  value={intNote}
                  onChange={(e) => setIntNote(e.target.value)}
                />
              </div>
              <button type="submit" className="kh-btn kh-btn-primary">
                <Plus size={15} />
                <span>{t('save')}</span>
              </button>
            </form>

            <section className="kh-card p-5">
              <h3 className="mb-3 text-sm font-bold text-[var(--text-primary)]">
                {t('interestRecordsTitle')} ({data.interestRecords.length})
              </h3>
              <div className="max-h-[380px] overflow-y-auto">
                <table className="kh-table">
                  <thead>
                    <tr>
                      <th>{t('date')}</th>
                      <th>{tr(lang, '投资人', '投資人', 'Investor')}</th>
                      <th>{t('platform')}</th>
                      <th className="text-right">{t('amount')}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {[...data.interestRecords]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((r) => (
                        <tr key={r.id}>
                          <td className="num text-xs">{r.date}</td>
                          <td className="text-xs font-semibold">
                            {(() => {
                              const inv = data.investors.find((i) => i.id === r.investorId);
                              return inv ? localizeInvestorName(inv.name, lang) : r.investorId;
                            })()}
                          </td>
                          <td className="text-xs text-[var(--text-secondary)]">
                            {localizePlatformName(r.platform, lang)}
                          </td>
                          <td className="num text-right text-xs font-semibold text-[var(--up)]">
                            +{fmtCurrency(r.amount)}
                          </td>
                          <td className="text-right">
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  !confirm(
                                    tr(
                                      lang,
                                      '确认删除该利息记录？',
                                      '確認刪除該利息紀錄？',
                                      'Delete this interest record?'
                                    )
                                  )
                                )
                                  return;
                                onUpdateData(
                                  (prev) => ({
                                    ...prev,
                                    interestRecords: prev.interestRecords.filter(
                                      (item) => item.id !== r.id
                                    ),
                                  }),
                                  tr(lang, '已删除利息记录', '已刪除利息紀錄', 'Interest record deleted')
                                );
                              }}
                              className="text-[var(--down)] bg-transparent border-0 cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[0.85fr_1.15fr] items-start">
          <form onSubmit={handleAddCommission} className="kh-card p-5 flex flex-col gap-3.5">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              {tr(lang, '录入管理人佣金', '錄入管理人佣金', 'Record Manager Commission')}
            </h3>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {tr(lang, '选择已有管理人', '選擇已有管理人', 'Select Existing Manager')}
              </label>
              <select
                className="kh-input"
                value={comManager}
                onChange={(e) => setComManager(e.target.value)}
              >
                {managers.map((m) => (
                  <option key={m} value={m}>
                    {localizeManagerName(m, lang)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {tr(
                  lang,
                  '或输入新管理人姓名（可选，自动保存至列表）',
                  '或輸入新管理人姓名（可選，自動儲存至列表）',
                  'Or enter new manager name (optional, saved automatically)'
                )}
              </label>
              <input
                type="text"
                className="kh-input"
                placeholder={tr(
                  lang,
                  '留空则使用上方选中项',
                  '留空則使用上方選中項',
                  'Leave blank to use selection above'
                )}
                value={newManagerName}
                onChange={(e) => setNewManagerName(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {t('boundProductLabel')}
              </label>
              <select
                className="kh-input"
                value={comProductId}
                onChange={(e) => {
                  setComProductId(e.target.value);
                  setComPhaseId('');
                }}
              >
                <option value="">{t('autoMatchProduct')}</option>
                {realProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {localizePlatformName(p.platform, lang)} · {localizeProductName(p.name, lang)}
                  </option>
                ))}
              </select>
            </div>
            {selectedComProduct && selectedComProduct.phases.length > 0 && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t('boundPhaseLabel')}
                </label>
                <select
                  className="kh-input"
                  value={comPhaseId}
                  onChange={(e) => setComPhaseId(e.target.value)}
                >
                  <option value="">{t('autoMatchPhase')}</option>
                  {selectedComProduct.phases.map((ph) => (
                    <option key={ph.id} value={ph.id}>
                      {localizePhaseLabel(ph, lang)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t('date')}
                </label>
                <input
                  type="date"
                  className="kh-input num"
                  value={comDate}
                  onChange={(e) => setComDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t('amount')} (¥)
                </label>
                <input
                  type="number"
                  step="0.01"
                  className="kh-input num"
                  value={comAmount}
                  onChange={(e) => setComAmount(e.target.value)}
                  required
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {t('platform')}
              </label>
              <input
                type="text"
                className="kh-input"
                value={comPlatform}
                onChange={(e) => setComPlatform(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {t('note')}
              </label>
              <input
                type="text"
                className="kh-input"
                value={comNote}
                onChange={(e) => setComNote(e.target.value)}
              />
            </div>
            <button type="submit" className="kh-btn kh-btn-primary">
              <Plus size={15} />
              <span>{t('save')}</span>
            </button>
          </form>

          <section className="kh-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                {t('commissionPaid')}:{' '}
                <span className="num text-[var(--orange-500)]">
                  {fmtCurrencyCompact(totalCommission, lang)}
                </span>
              </h3>
              <span className="num text-xs text-[var(--text-tertiary)]">
                {data.commissionRecords.length} {tr(lang, '条', '條', 'entries')}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="kh-table">
                <thead>
                  <tr>
                    <th>{t('date')}</th>
                    <th>{t('managerLabel')}</th>
                    <th>{t('productPhaseColumnLabel')}</th>
                    <th>{t('platform')}</th>
                    <th className="text-right">{t('amount')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {[...data.commissionRecords]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((r) => {
                      const prod = r.productId
                        ? data.products.find((p) => p.id === r.productId)
                        : null;
                      const ph = prod?.phases.find((item) => item.id === r.phaseId);
                      return (
                        <tr key={r.id}>
                          <td className="num text-xs">{r.date}</td>
                          <td className="text-xs font-semibold">
                            {localizeManagerName(r.managerName, lang)}
                          </td>
                          <td className="text-xs text-[var(--text-secondary)]">
                            {prod ? (
                              <div className="flex flex-wrap items-center gap-1">
                                <span>{localizeProductName(prod.name, lang)}</span>
                                {ph && (
                                  <span className="rounded-[5px] bg-[var(--brand-soft)] px-1.5 py-0.5 text-[0.66rem] font-medium text-[var(--brand)]">
                                    {localizePhaseShortLabel(ph, lang)}
                                  </span>
                                )}
                              </div>
                            ) : r.phaseId ? (
                              <span className="num text-[0.7rem]">{r.phaseId}</span>
                            ) : (
                              <span className="text-[var(--text-tertiary)]">
                                {tr(lang, '自动', '自動', 'Auto')}
                              </span>
                            )}
                          </td>
                          <td className="text-xs text-[var(--text-secondary)]">
                            {localizePlatformName(r.platform, lang)}
                          </td>
                          <td className="num text-right text-xs font-semibold text-[var(--orange-500)]">
                            {fmtCurrency(r.amount)}
                          </td>
                          <td className="text-right">
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  !confirm(
                                    tr(
                                      lang,
                                      '确认删除该佣金记录？',
                                      '確認刪除該佣金紀錄？',
                                      'Delete this commission record?'
                                    )
                                  )
                                )
                                  return;
                                onUpdateData(
                                  (prev) => ({
                                    ...prev,
                                    commissionRecords: prev.commissionRecords.filter(
                                      (item) => item.id !== r.id
                                    ),
                                  }),
                                  tr(lang, '已删除佣金记录', '已刪除佣金紀錄', 'Commission record deleted')
                                );
                              }}
                              className="text-[var(--down)] bg-transparent border-0 cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
