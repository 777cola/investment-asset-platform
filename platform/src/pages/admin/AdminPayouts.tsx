import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  computeSegmentedInterest,
  fmtCurrency,
  fmtCurrencyCompact,
  fmtCurrencyExact,
  todayIso,
} from '../../core/finance';
import { generateUniqueId } from '../../core/storage';
import type { PlatformDataV2 } from '../../core/schema';
import type { I18nKey, Lang } from '../../i18n/dict';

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

  const managers = data.settings.managers.length ? data.settings.managers : ['黄斐斐'];
  const [comManager, setComManager] = useState<string>(managers[0]);
  const [newManagerName, setNewManagerName] = useState('');
  const [comDate, setComDate] = useState(todayIso());
  const [comPlatform, setComPlatform] = useState('银行转账');
  const [comAmount, setComAmount] = useState('');
  const [comNote, setComNote] = useState('');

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
      '已添加利息发放记录'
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
          },
        ],
      }),
      '已添加佣金发放记录'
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
                  固定利率投资人应计与已发核对（截至 {data.snapshotDate}）
                </h2>
                <span className="num text-xs font-semibold text-[var(--up)]">
                  {t('paidInterest')}: {fmtCurrencyCompact(totalInterest, lang)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="kh-table">
                  <thead>
                    <tr>
                      <th>投资人</th>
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
                          {inv.name} <span className="num text-xs text-[var(--text-tertiary)]">#{inv.id}</span>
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
              <h3 className="text-sm font-bold text-[var(--text-primary)]">录入利息发放</h3>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  投资人
                </label>
                <select
                  className="kh-input"
                  value={intInvestorId}
                  onChange={(e) => setIntInvestorId(e.target.value)}
                  required
                >
                  {realInvestors.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.name} (#{inv.id})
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
                      <th>投资人</th>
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
                            {data.investors.find((i) => i.id === r.investorId)?.name || r.investorId}
                          </td>
                          <td className="text-xs text-[var(--text-secondary)]">{r.platform}</td>
                          <td className="num text-right text-xs font-semibold text-[var(--up)]">
                            +{fmtCurrency(r.amount)}
                          </td>
                          <td className="text-right">
                            <button
                              type="button"
                              onClick={() => {
                                if (!confirm('确认删除该利息记录？')) return;
                                onUpdateData(
                                  (prev) => ({
                                    ...prev,
                                    interestRecords: prev.interestRecords.filter(
                                      (item) => item.id !== r.id
                                    ),
                                  }),
                                  '已删除利息记录'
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
            <h3 className="text-sm font-bold text-[var(--text-primary)]">录入管理人佣金</h3>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                选择已有管理人
              </label>
              <select
                className="kh-input"
                value={comManager}
                onChange={(e) => setComManager(e.target.value)}
              >
                {managers.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                或输入新管理人姓名（可选，自动保存至列表）
              </label>
              <input
                type="text"
                className="kh-input"
                placeholder="留空则使用上方选中项"
                value={newManagerName}
                onChange={(e) => setNewManagerName(e.target.value)}
              />
            </div>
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
                {data.commissionRecords.length} 条
              </span>
            </div>
            <table className="kh-table">
              <thead>
                <tr>
                  <th>{t('date')}</th>
                  <th>{t('managerLabel')}</th>
                  <th>{t('platform')}</th>
                  <th className="text-right">{t('amount')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {[...data.commissionRecords]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((r) => (
                    <tr key={r.id}>
                      <td className="num text-xs">{r.date}</td>
                      <td className="text-xs font-semibold">{r.managerName}</td>
                      <td className="text-xs text-[var(--text-secondary)]">{r.platform}</td>
                      <td className="num text-right text-xs font-semibold text-[var(--orange-500)]">
                        {fmtCurrency(r.amount)}
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => {
                            if (!confirm('确认删除该佣金记录？')) return;
                            onUpdateData(
                              (prev) => ({
                                ...prev,
                                commissionRecords: prev.commissionRecords.filter(
                                  (item) => item.id !== r.id
                                ),
                              }),
                              '已删除佣金记录'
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
          </section>
        </div>
      )}
    </div>
  );
}
