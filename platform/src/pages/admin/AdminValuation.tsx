import React, { useMemo, useRef, useState } from 'react';
import { Check, FileSpreadsheet, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import {
  computeProductAnalytics,
  fmtCurrency,
  fmtNav,
  fmtSignedPct,
  todayIso,
  visibleRealProducts,
} from '../../core/finance';
import { parseFuturesAiExcel, type ParsedFuturesWorkbook } from '../../core/excelFutures';
import { generateUniqueId } from '../../core/storage';
import type { PlatformDataV2 } from '../../core/schema';
import type { I18nKey, Lang } from '../../i18n/dict';
import {
  localizePhaseLabel,
  localizePhaseShortLabel,
  localizePlatformName,
  localizeProductName,
  tr,
} from '../../i18n/localize';

interface AdminValuationProps {
  data: PlatformDataV2;
  onUpdateData: (updater: (prev: PlatformDataV2) => PlatformDataV2, message?: string) => void;
  lang?: Lang;
  t: (key: I18nKey) => string;
}

export function AdminValuation({ data, onUpdateData, lang = 'zh', t }: AdminValuationProps) {
  const [tab, setTab] = useState<'batch' | 'profit' | 'benchmarks'>('batch');
  const realProducts = useMemo(() => visibleRealProducts(data.products), [data.products]);

  // 批量估值录入状态
  const [batchDate, setBatchDate] = useState(todayIso());
  const [batchValues, setBatchValues] = useState<Record<string, string>>({});

  // 单产品历史查看与编辑
  const [inspectProductId, setInspectProductId] = useState<string>(realProducts[0]?.id || '');
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [editingVal, setEditingVal] = useState<string>('');

  // 利润提取表单
  const riskProducts = useMemo(
    () => realProducts.filter((p) => !p.excludeFromRiskTotal && p.category !== 'cash'),
    [realProducts]
  );
  const [profitProdId, setProfitProdId] = useState<string>(riskProducts[0]?.id || '');
  const [profitPhaseId, setProfitPhaseId] = useState<string>('');
  const [profitDate, setProfitDate] = useState(todayIso());
  const [profitAmount, setProfitAmount] = useState('');
  const [profitNote, setProfitNote] = useState('');

  const selectedProfitProduct = useMemo(
    () => riskProducts.find((p) => p.id === profitProdId) || null,
    [riskProducts, profitProdId]
  );

  // 基准指数表单
  const [benchKey, setBenchKey] = useState<'csi1000' | 'cta' | 'citicComposite' | 'zhongtaiComposite'>('csi1000');
  const [benchDate, setBenchDate] = useState(todayIso());
  const [benchVal, setBenchVal] = useState('');
  const excelSyncInputRef = useRef<HTMLInputElement | null>(null);

  const handleSyncFuturesExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    try {
      const results: ParsedFuturesWorkbook[] = [];
      for (const file of files) {
        const buf = await file.arrayBuffer();
        results.push(await parseFuturesAiExcel(buf, file.name));
      }
      onUpdateData((prev) => {
        let nextProducts = [...prev.products];
        let nextBenchmarks = { ...prev.benchmarks };
        let nextSnapshot = prev.snapshotDate;
        for (const r of results) {
          if (r.removeProductIds?.length) {
            const toRemove = new Set(r.removeProductIds);
            nextProducts = nextProducts.filter((p) => !toRemove.has(p.id));
          }
          const exists = nextProducts.some((p) => p.id === r.product.id);
          nextProducts = exists
            ? nextProducts.map((p) => (p.id === r.product.id ? r.product : p))
            : [r.product, ...nextProducts];
          if (r.benchmarkKey && r.benchmarkSeries.length > 0) {
            nextBenchmarks = { ...nextBenchmarks, [r.benchmarkKey]: r.benchmarkSeries };
          }
          if (r.latestDate && r.latestDate > nextSnapshot) {
            nextSnapshot = r.latestDate;
          }
        }
        return {
          ...prev,
          snapshotDate: nextSnapshot,
          products: nextProducts,
          benchmarks: nextBenchmarks,
        };
      }, tr(
        lang,
        `已同步 ${results.map((r) => `${r.product.platform}·${r.product.name}(${r.product.valueHistory.length}日)`).join('、')}`,
        `已同步 ${results.map((r) => `${r.product.platform}·${r.product.name}(${r.product.valueHistory.length}日)`).join('、')}`,
        `Synced ${results.map((r) => `${localizePlatformName(r.product.platform, lang)} (${r.product.valueHistory.length}d)`).join(', ')}`
      ));
    } catch (err) {
      alert(
        `${tr(lang, '同步期货 Excel 失败：', '同步期貨 Excel 失敗：', 'Failed to sync Futures Excel: ')}${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      e.target.value = '';
    }
  };

  const analyticsMap = useMemo(() => {
    const m = new Map<string, ReturnType<typeof computeProductAnalytics>>();
    for (const p of realProducts) {
      m.set(p.id, computeProductAnalytics(p, data.profitRecords));
    }
    return m;
  }, [realProducts, data.profitRecords]);

  const handleSaveBatch = (e: React.FormEvent) => {
    e.preventDefault();
    const updates: Array<{ productId: string; value: number }> = [];
    for (const p of realProducts) {
      const raw = (batchValues[p.id] || '').trim();
      if (!raw) continue;
      const num = parseFloat(raw);
      if (Number.isFinite(num) && num >= 0) {
        updates.push({ productId: p.id, value: num });
      }
    }
    if (updates.length === 0) return;

    onUpdateData((prev) => {
      const map = new Map(updates.map((u) => [u.productId, u.value]));
      const nextProducts = prev.products.map((p) => {
        const nextVal = map.get(p.id);
        if (nextVal === undefined) return p;
        const exists = p.valueHistory.some((h) => h.date === batchDate);
        const nextHistory = exists
          ? p.valueHistory.map((h) => (h.date === batchDate ? { ...h, value: nextVal } : h))
          : [...p.valueHistory, { date: batchDate, value: nextVal }];
        nextHistory.sort((a, b) => a.date.localeCompare(b.date));
        return { ...p, valueHistory: nextHistory };
      });
      const nextSnapshot = batchDate > prev.snapshotDate ? batchDate : prev.snapshotDate;
      return { ...prev, snapshotDate: nextSnapshot, products: nextProducts };
    }, tr(
      lang,
      `已批量更新 ${updates.length} 个产品 ${batchDate} 的估值`,
      `已批次更新 ${updates.length} 個產品 ${batchDate} 的估值`,
      `Updated ${updates.length} product valuations for ${batchDate}`
    ));
    setBatchValues({});
  };

  const inspectedProduct = realProducts.find((p) => p.id === inspectProductId) || null;
  const inspectedHistory = useMemo(() => {
    if (!inspectedProduct) return [];
    return [...inspectedProduct.valueHistory].sort((a, b) => b.date.localeCompare(a.date));
  }, [inspectedProduct]);

  const handleSaveHistoryEdit = (date: string) => {
    if (!inspectedProduct) return;
    const num = parseFloat(editingVal);
    if (!Number.isFinite(num) || num < 0) return;
    onUpdateData(
      (prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === inspectedProduct.id
            ? {
                ...p,
                valueHistory: p.valueHistory.map((h) =>
                  h.date === date ? { ...h, value: num } : h
                ),
              }
            : p
        ),
      }),
      tr(
        lang,
        `已修改 ${inspectedProduct.name} ${date} 估值`,
        `已修改 ${inspectedProduct.name} ${date} 估值`,
        `Updated ${localizeProductName(inspectedProduct.name, lang)} valuation on ${date}`
      )
    );
    setEditingDate(null);
  };

  const handleDeleteHistoryPoint = (date: string) => {
    if (
      !inspectedProduct ||
      !confirm(
        tr(
          lang,
          `确定删除 ${inspectedProduct.name} 在 ${date} 的估值记录吗？`,
          `確定刪除 ${inspectedProduct.name} 在 ${date} 的估值紀錄嗎？`,
          `Delete valuation for ${localizeProductName(inspectedProduct.name, lang)} on ${date}?`
        )
      )
    ) {
      return;
    }
    onUpdateData(
      (prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === inspectedProduct.id
            ? { ...p, valueHistory: p.valueHistory.filter((h) => h.date !== date) }
            : p
        ),
      }),
      tr(lang, `已删除 ${date} 估值记录`, `已刪除 ${date} 估值紀錄`, `Deleted valuation on ${date}`)
    );
  };

  const handleAddProfit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(profitAmount);
    if (!profitProdId || !profitDate || !Number.isFinite(amt) || amt <= 0) return;
    onUpdateData(
      (prev) => ({
        ...prev,
        profitRecords: [
          ...prev.profitRecords,
          {
            id: generateUniqueId('PROF'),
            productId: profitProdId,
            date: profitDate,
            amount: amt,
            note: profitNote.trim(),
            ...(profitPhaseId ? { phaseId: profitPhaseId } : {}),
          },
        ],
      }),
      tr(lang, '已保存利润提取记录', '已儲存利潤提取紀錄', 'Profit extraction recorded')
    );
    setProfitAmount('');
    setProfitNote('');
  };

  const handleDeleteProfit = (id: string) => {
    if (
      !confirm(
        tr(lang, '确认删除该笔利润提取记录？', '確認刪除該筆利潤提取紀錄？', 'Delete this profit extraction record?')
      )
    )
      return;
    onUpdateData(
      (prev) => ({
        ...prev,
        profitRecords: prev.profitRecords.filter((r) => r.id !== id),
      }),
      tr(lang, '已删除利润提取记录', '已刪除利潤提取紀錄', 'Profit extraction deleted')
    );
  };

  const handleSaveBenchmark = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(benchVal);
    if (!benchDate || !Number.isFinite(num) || num <= 0) return;
    onUpdateData(
      (prev) => {
        const list = prev.benchmarks[benchKey];
        const exists = list.some((p) => p.date === benchDate);
        const nextList = exists
          ? list.map((p) => (p.date === benchDate ? { date: benchDate, value: num } : p))
          : [...list, { date: benchDate, value: num }];
        nextList.sort((a, b) => a.date.localeCompare(b.date));
        return {
          ...prev,
          benchmarks: { ...prev.benchmarks, [benchKey]: nextList },
        };
      },
      tr(
        lang,
        `已更新基准 ${benchKey.toUpperCase()} (${benchDate})`,
        `已更新基準 ${benchKey.toUpperCase()} (${benchDate})`,
        `Updated benchmark ${benchKey.toUpperCase()} (${benchDate})`
      )
    );
    setBenchVal('');
  };

  const benchMetaMap: Record<typeof benchKey, { label: string; detail?: string }> = {
    csi1000: { label: t('benchmarkCsi1000') },
    cta: { label: t('benchmarkCta') },
    citicComposite: {
      label: t('benchmarkCiticComposite'),
      detail: t('benchmarkCiticCompositeDetail'),
    },
    zhongtaiComposite: {
      label: t('benchmarkZhongtaiComposite'),
      detail: t('benchmarkZhongtaiCompositeDetail'),
    },
  };

  const totalProfit = data.profitRecords.reduce((s, r) => s + r.amount, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[1.35rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-tight">
            {t('navAdminValuation')}
          </h1>
          <button
            type="button"
            onClick={() => excelSyncInputRef.current?.click()}
            className="kh-btn kh-btn-ghost kh-btn-sm"
          >
            <FileSpreadsheet size={14} />
            <span>{t('syncFuturesExcel')}</span>
          </button>
          <input
            ref={excelSyncInputRef}
            type="file"
            accept=".xlsx,.xls"
            multiple
            className="hidden"
            onChange={handleSyncFuturesExcel}
          />
        </div>

        <div className="kh-segmented">
          {(['batch', 'profit', 'benchmarks'] as const).map((k) => {
            const labelKey: Record<typeof k, I18nKey> = {
              batch: 'batchValuationTab',
              profit: 'profitExtractionTab',
              benchmarks: 'benchmarksTab',
            };
            return (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`kh-segmented-btn ${tab === k ? 'is-active' : ''}`}
              >
                {t(labelKey[k])}
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'batch' && (
        <>
          {/* 批量估值录入矩阵 */}
          <form onSubmit={handleSaveBatch} className="kh-card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  {t('batchValuationTab')}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {tr(
                    lang,
                    '选定日期后一次性录入多个产品市值，实时校验涨跌幅与预计单位净值，留空项不会覆盖',
                    '選定日期後一次性錄入多個產品市值，即時校驗漲跌幅與預計單位淨值，留空項不會覆蓋',
                    'Enter market values for multiple products on a target date; blank fields are left untouched.'
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t('batchDateLabel')}
                </label>
                <input
                  type="date"
                  className="kh-input h-9 w-36 text-xs num"
                  value={batchDate}
                  onChange={(e) => setBatchDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="kh-table">
                <thead>
                  <tr>
                    <th>{t('productName')}</th>
                    <th className="text-right">{t('prevValuation')}</th>
                    <th className="text-right">{t('newValuation')}</th>
                    <th className="text-right">{t('dailyChange')}</th>
                    <th className="text-right">{t('impliedUnitNav')}</th>
                  </tr>
                </thead>
                <tbody>
                  {realProducts.map((p) => {
                    const pa = analyticsMap.get(p.id)!;
                    const inputVal = batchValues[p.id] || '';
                    const parsed = parseFloat(inputVal);
                    const hasNew = inputVal.trim() !== '' && Number.isFinite(parsed) && parsed >= 0;
                    const pctChange =
                      hasNew && pa.latestValue > 0
                        ? (parsed - pa.latestValue) / pa.latestValue
                        : null;
                    const impliedNav =
                      hasNew && pa.latestPoolShares > 0 ? parsed / pa.latestPoolShares : null;
                    return (
                      <tr key={p.id} style={{ opacity: pa.isClosed ? 0.65 : 1 }}>
                        <td>
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold">{localizeProductName(p.name, lang)}</span>
                            {pa.isClosed && (
                              <span
                                className="kh-squircle rounded-[6px] px-1.5 py-0.5 text-[0.65rem] font-semibold"
                                style={{ background: 'var(--down-bg)', color: 'var(--down)' }}
                              >
                                {t('statusClosed')}
                              </span>
                            )}
                            {pa.isWindingDown && (
                              <span
                                className="kh-squircle rounded-[6px] px-1.5 py-0.5 text-[0.65rem] font-semibold"
                                style={{ background: 'var(--warn-bg)', color: 'var(--warn)' }}
                              >
                                {t('statusWindingDown')}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[var(--text-tertiary)]">
                            {localizePlatformName(p.platform, lang)}
                          </div>
                        </td>
                        <td className="num text-right">
                          <div>{fmtCurrency(pa.latestValue)}</div>
                          <div className="text-[0.7rem] text-[var(--text-tertiary)]">
                            {pa.latestValueDate || '-'}
                          </div>
                        </td>
                        <td className="text-right">
                          {pa.isClosed ? (
                            <span className="text-xs text-[var(--text-tertiary)]">
                              {tr(
                                lang,
                                '已清盘归档（如需修订请在下方历史表中编辑）',
                                '已清盤歸檔（如需修訂請在下方歷史表中編輯）',
                                'Liquidated (edit historical rows below if needed)'
                              )}
                            </span>
                          ) : (
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              className="kh-input h-9 w-40 text-right num ml-auto"
                              placeholder={String(Math.round(pa.latestValue))}
                              value={inputVal}
                              onChange={(e) =>
                                setBatchValues((prev) => ({ ...prev, [p.id]: e.target.value }))
                              }
                            />
                          )}
                        </td>
                        <td
                          className="num text-right font-semibold"
                          style={{
                            color:
                              pctChange === null
                                ? 'var(--text-tertiary)'
                                : pctChange >= 0
                                  ? 'var(--up)'
                                  : 'var(--down)',
                          }}
                        >
                          {pctChange === null ? '-' : fmtSignedPct(pctChange)}
                        </td>
                        <td className="num text-right font-semibold text-[var(--text-primary)]">
                          {impliedNav === null ? fmtNav(pa.latestUnitNav) : fmtNav(impliedNav)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex justify-end">
              <button type="submit" className="kh-btn kh-btn-primary">
                <Save size={15} />
                <span>{t('saveBatchValuation')}</span>
              </button>
            </div>
          </form>

          {/* 单产品历史估值查询与行内编辑（彻底修复旧版坏掉的 edit-value-history） */}
          <section className="kh-card p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                {t('valueHistoryTitle')}
              </h2>
              <select
                className="kh-input h-9 w-full sm:w-auto sm:min-w-[180px] max-w-full text-xs"
                value={inspectProductId}
                onChange={(e) => {
                  setInspectProductId(e.target.value);
                  setEditingDate(null);
                }}
              >
                {realProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {localizeProductName(p.name, lang)} ({localizePlatformName(p.platform, lang)}) ·{' '}
                    {p.valueHistory.length} {tr(lang, '条', '條', 'pts')}
                  </option>
                ))}
              </select>
            </div>

            <div className="max-h-[340px] overflow-auto">
              <table className="kh-table">
                <thead>
                  <tr>
                    <th>{t('date')}</th>
                    <th className="text-right">{t('marketValue')}</th>
                    <th className="text-right">{t('dailyChange')}</th>
                    <th className="text-right">{t('actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {inspectedHistory.map((h, idx) => {
                    const prev = inspectedHistory[idx + 1];
                    const delta = prev ? h.value - prev.value : 0;
                    const isEditing = editingDate === h.date;
                    return (
                      <tr key={h.date}>
                        <td className="num">{h.date}</td>
                        <td className="num text-right font-semibold">
                          {isEditing ? (
                            <input
                              type="number"
                              step="0.01"
                              className="kh-input h-8 w-36 text-right num ml-auto"
                              value={editingVal}
                              onChange={(e) => setEditingVal(e.target.value)}
                            />
                          ) : (
                            fmtCurrency(h.value)
                          )}
                        </td>
                        <td
                          className="num text-right"
                          style={{ color: delta >= 0 ? 'var(--up)' : 'var(--down)' }}
                        >
                          {prev ? `${delta >= 0 ? '+' : ''}${fmtCurrency(delta)}` : '-'}
                        </td>
                        <td className="text-right">
                          {isEditing ? (
                            <div className="inline-flex gap-1">
                              <button
                                type="button"
                                onClick={() => handleSaveHistoryEdit(h.date)}
                                className="kh-btn kh-btn-primary kh-btn-sm"
                              >
                                <Check size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingDate(null)}
                                className="kh-btn kh-btn-ghost kh-btn-sm"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingDate(h.date);
                                  setEditingVal(String(h.value));
                                }}
                                className="kh-btn kh-btn-ghost kh-btn-sm"
                              >
                                <Pencil size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteHistoryPoint(h.date)}
                                className="kh-btn kh-btn-danger kh-btn-sm"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {tab === 'profit' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[0.9fr_1.1fr] items-start">
          <form onSubmit={handleAddProfit} className="kh-card p-5 flex flex-col gap-3.5">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                {t('profitExtractionTab')}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {tr(
                  lang,
                  '记录从策略账户提取的已实现利润，系统会自动计入产品累计净值与历史利润瀑布',
                  '紀錄從策略帳戶提取的已實現利潤，系統會自動計入產品累計淨值與歷史利潤瀑布',
                  'Log realized profit extractions; automatically reflected in cumulative NAV and the profit waterfall.'
                )}
              </p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {t('productName')}
              </label>
              <select
                className="kh-input"
                value={profitProdId}
                onChange={(e) => {
                  setProfitProdId(e.target.value);
                  setProfitPhaseId('');
                }}
                required
              >
                {riskProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {localizeProductName(p.name, lang)} ({localizePlatformName(p.platform, lang)})
                  </option>
                ))}
              </select>
            </div>
            {selectedProfitProduct && selectedProfitProduct.phases.length > 0 && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t('boundPhaseLabel')}
                </label>
                <select
                  className="kh-input"
                  value={profitPhaseId}
                  onChange={(e) => setProfitPhaseId(e.target.value)}
                >
                  <option value="">{t('autoMatchPhase')}</option>
                  {selectedProfitProduct.phases.map((ph) => (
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
                  value={profitDate}
                  onChange={(e) => setProfitDate(e.target.value)}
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
                  value={profitAmount}
                  onChange={(e) => setProfitAmount(e.target.value)}
                  required
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {t('note')}
              </label>
              <input
                type="text"
                className="kh-input"
                value={profitNote}
                onChange={(e) => setProfitNote(e.target.value)}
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
                {t('extractedProfit')}: <span className="num text-[var(--up)]">{fmtCurrency(totalProfit)}</span>
              </h3>
              <span className="num text-xs text-[var(--text-tertiary)]">
                {data.profitRecords.length} {tr(lang, '条', '條', 'entries')}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="kh-table">
                <thead>
                  <tr>
                    <th>{t('date')}</th>
                    <th>{t('productName')}</th>
                    <th>{t('phaseColumnLabel')}</th>
                    <th className="text-right">{t('amount')}</th>
                    <th>{t('note')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {[...data.profitRecords]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((r) => {
                      const prod = data.products.find((p) => p.id === r.productId);
                      const ph = prod?.phases.find((item) => item.id === r.phaseId);
                      return (
                        <tr key={r.id}>
                          <td className="num text-xs">{r.date}</td>
                          <td className="text-xs font-semibold">
                            {prod ? localizeProductName(prod.name, lang) : r.productId}
                          </td>
                          <td className="text-xs text-[var(--text-secondary)]">
                            {ph ? (
                              <span className="rounded-[5px] bg-[var(--brand-soft)] px-1.5 py-0.5 text-[0.68rem] font-medium text-[var(--brand)]">
                                {localizePhaseShortLabel(ph, lang)}
                              </span>
                            ) : r.phaseId ? (
                              <span className="num text-[0.7rem]">{r.phaseId}</span>
                            ) : (
                              <span className="text-[var(--text-tertiary)]">
                                {tr(lang, '自动', '自動', 'Auto')}
                              </span>
                            )}
                          </td>
                          <td className="num text-right text-xs font-semibold text-[var(--up)]">
                            +{fmtCurrency(r.amount)}
                          </td>
                          <td className="text-xs text-[var(--text-secondary)]">{r.note || '-'}</td>
                          <td className="text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteProfit(r.id)}
                              className="text-xs text-[var(--down)] bg-transparent border-0 cursor-pointer"
                            >
                              {t('delete')}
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

      {tab === 'benchmarks' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[0.85fr_1.15fr] items-start">
          <form onSubmit={handleSaveBenchmark} className="kh-card p-5 flex flex-col gap-3.5">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              {t('benchmarksTab')}
            </h2>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {tr(lang, '基准序列', '基準序列', 'Benchmark Series')}
              </label>
              <select
                className="kh-input"
                value={benchKey}
                onChange={(e) =>
                  setBenchKey(
                    e.target.value as 'csi1000' | 'cta' | 'citicComposite' | 'zhongtaiComposite'
                  )
                }
              >
                <option value="csi1000">
                  {t('benchmarkCsi1000')} ({data.benchmarks.csi1000.length}{' '}
                  {tr(lang, '点', '點', 'pts')})
                </option>
                <option value="cta">
                  {t('benchmarkCta')} ({data.benchmarks.cta.length} {tr(lang, '点', '點', 'pts')})
                </option>
                <option value="citicComposite" title={t('benchmarkCiticCompositeDetail')}>
                  {t('benchmarkCiticComposite')} ({data.benchmarks.citicComposite.length}{' '}
                  {tr(lang, '点', '點', 'pts')})
                </option>
                <option value="zhongtaiComposite" title={t('benchmarkZhongtaiCompositeDetail')}>
                  {t('benchmarkZhongtaiComposite')} ({data.benchmarks.zhongtaiComposite.length}{' '}
                  {tr(lang, '点', '點', 'pts')})
                </option>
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
                  value={benchDate}
                  onChange={(e) => setBenchDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {tr(lang, '收盘点位 / 净值', '收盤點位 / 淨值', 'Close / NAV')}
                </label>
                <input
                  type="number"
                  step="0.0001"
                  className="kh-input num"
                  value={benchVal}
                  onChange={(e) => setBenchVal(e.target.value)}
                  required
                />
              </div>
            </div>
            <button type="submit" className="kh-btn kh-btn-primary">
              <Plus size={15} />
              <span>{tr(lang, '录入 / 更新点位', '錄入 / 更新點位', 'Record / Update Point')}</span>
            </button>
          </form>

          <section className="kh-card p-5">
            <h3 className="mb-3 text-sm font-bold text-[var(--text-primary)] flex flex-wrap items-center gap-1.5">
              <span>{tr(lang, '最近 20 条记录', '最近 20 條紀錄', 'Latest 20 Points')}</span>
              <span>(</span>
              {benchMetaMap[benchKey].detail ? (
                <span
                  className="kh-hover-tip"
                  tabIndex={0}
                  title={benchMetaMap[benchKey].detail}
                >
                  {benchMetaMap[benchKey].label}
                  <span className="kh-hover-tip-card">{benchMetaMap[benchKey].detail}</span>
                </span>
              ) : (
                <span>{benchMetaMap[benchKey].label}</span>
              )}
              <span>)</span>
            </h3>
            <div className="max-h-[300px] overflow-y-auto">
              <table className="kh-table">
                <thead>
                  <tr>
                    <th>{t('date')}</th>
                    <th className="text-right">
                      {tr(lang, '点位 / 净值', '點位 / 淨值', 'Level / NAV')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[...data.benchmarks[benchKey]]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .slice(0, 20)
                    .map((pt) => (
                      <tr key={pt.date}>
                        <td className="num">{pt.date}</td>
                        <td className="num text-right font-semibold">{pt.value}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
