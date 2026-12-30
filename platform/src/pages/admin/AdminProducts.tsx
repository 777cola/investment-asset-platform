import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Eye, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  computeProductAnalytics,
  fmtCurrency,
  fmtCurrencyCompact,
  fmtNav,
  fmtPct,
  fmtSignedPct,
  todayIso,
  visibleRealProducts,
} from '../../core/finance';
import { generateUniqueId } from '../../core/storage';
import type {
  AssetCategory,
  BenchmarkId,
  CashFlowItem,
  PlatformDataV2,
  ProductPhase,
  ProductStatus,
  ProductV2,
} from '../../core/schema';
import type { I18nKey, Lang } from '../../i18n/dict';
import {
  localizePhaseLabel,
  localizePlatformName,
  localizeProductName,
  tr,
} from '../../i18n/localize';

interface AdminProductsProps {
  data: PlatformDataV2;
  onUpdateData: (updater: (prev: PlatformDataV2) => PlatformDataV2, message?: string) => void;
  onInspectProduct?: (productId: string) => void;
  lang: Lang;
  t: (key: I18nKey) => string;
}

const CATEGORIES: Array<{ value: AssetCategory; key: I18nKey }> = [
  { value: 'equity', key: 'catEquity' },
  { value: 'fund', key: 'catFund' },
  { value: 'futures', key: 'catFutures' },
  { value: 'bond', key: 'catBond' },
  { value: 'commodity', key: 'catCommodity' },
  { value: 'reit', key: 'catReit' },
  { value: 'cash', key: 'catCash' },
  { value: 'other', key: 'catOther' },
];

export function AdminProducts({
  data,
  onUpdateData,
  onInspectProduct,
  lang,
  t,
}: AdminProductsProps) {
  const products = useMemo(() => {
    const raw = visibleRealProducts(data.products);
    // 统一顺序：运行中策略 -> 已清盘（招商银行基金）-> 近乎封盘尾仓（东方财富股票）
    const rank = (status?: ProductStatus) =>
      status === 'closed' ? 1 : status === 'winding_down' ? 2 : 0;
    return [...raw].sort((a, b) => rank(a.status) - rank(b.status));
  }, [data.products]);
  const [editing, setEditing] = useState<ProductV2 | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [expandedPhaseIdx, setExpandedPhaseIdx] = useState<number | null>(null);

  const openNew = () => {
    setIsNew(true);
    setExpandedPhaseIdx(null);
    setEditing({
      id: generateUniqueId('P'),
      name: '',
      code: '',
      platform: '',
      category: 'equity',
      notes: '',
      createdAt: todayIso(),
      demo: false,
      excludeFromRiskTotal: false,
      benchmarkId: 'csi1000',
      status: 'active',
      closedAt: null,
      transition: null,
      phases: [],
      transactions: [],
      valueHistory: [],
    });
  };

  const openEdit = (p: ProductV2) => {
    setIsNew(false);
    setExpandedPhaseIdx(null);
    setEditing({
      ...p,
      status: p.status || 'active',
      closedAt: p.closedAt || null,
      transition: p.transition ? { ...p.transition, tranches: [...p.transition.tranches] } : null,
      transactions: p.transactions.map((tx) => ({ ...tx })),
      phases: p.phases.map((ph) => ({ ...ph })),
    });
  };

  const statusMeta = (status: ProductStatus) => {
    if (status === 'closed') {
      return { label: t('statusClosed'), color: 'var(--down)' };
    }
    if (status === 'winding_down') {
      return { label: t('statusWindingDown'), color: 'var(--warn)' };
    }
    return { label: t('statusActive'), color: 'var(--up)' };
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    const cleanPhases: ProductPhase[] = editing.phases
      .filter((ph) => ph.id.trim() && ph.label.trim())
      .map((ph) => ({
        id: ph.id.trim(),
        label: ph.label.trim(),
        ...(ph.labelHant?.trim() ? { labelHant: ph.labelHant.trim() } : {}),
        ...(ph.labelEn?.trim() ? { labelEn: ph.labelEn.trim() } : {}),
        ...(ph.startDate?.trim() ? { startDate: ph.startDate.trim() } : {}),
        ...(ph.endDate?.trim() ? { endDate: ph.endDate.trim() } : {}),
        ...(ph.capitalStructure?.trim() ? { capitalStructure: ph.capitalStructure.trim() } : {}),
        ...(ph.cooperationTerms?.trim() ? { cooperationTerms: ph.cooperationTerms.trim() } : {}),
        ...(ph.statusNote?.trim() ? { statusNote: ph.statusNote.trim() } : {}),
        ...(ph.ownerPrincipal != null && Number.isFinite(ph.ownerPrincipal)
          ? { ownerPrincipal: ph.ownerPrincipal }
          : {}),
        ...(ph.managerMargin != null && Number.isFinite(ph.managerMargin)
          ? { managerMargin: ph.managerMargin }
          : {}),
        ...(ph.compensationReceived != null && Number.isFinite(ph.compensationReceived)
          ? { compensationReceived: ph.compensationReceived }
          : {}),
        ...(ph.profitSplitRatio?.trim() ? { profitSplitRatio: ph.profitSplitRatio.trim() } : {}),
      }));
    const clean: ProductV2 = {
      ...editing,
      name: editing.name.trim(),
      platform: editing.platform.trim(),
      excludeFromRiskTotal: editing.category === 'cash' || editing.excludeFromRiskTotal,
      phases: cleanPhases,
      transactions: editing.transactions.filter((tx) => tx.date && tx.amount > 0),
    };
    onUpdateData((prev) => {
      if (isNew) {
        return { ...prev, products: [clean, ...prev.products] };
      }
      return {
        ...prev,
        products: prev.products.map((p) => (p.id === clean.id ? clean : p)),
      };
    }, tr(lang, `已保存产品 ${clean.name}`, `已儲存產品 ${clean.name}`, `Saved product ${clean.name}`));
    setEditing(null);
  };

  const handleDelete = (p: ProductV2) => {
    if (
      !confirm(
        tr(
          lang,
          `确认删除产品「${p.name}」吗？`,
          `確認刪除產品「${p.name}」嗎？`,
          `Delete product "${p.name}"?`
        )
      )
    )
      return;
    onUpdateData(
      (prev) => ({ ...prev, products: prev.products.filter((item) => item.id !== p.id) }),
      tr(lang, `已删除产品 ${p.name}`, `已刪除產品 ${p.name}`, `Deleted product ${p.name}`)
    );
  };

  const addPhaseRow = () => {
    if (!editing) return;
    const nextNum = editing.phases.length + 1;
    const nextPhase: ProductPhase = {
      id: `phase${nextNum}`,
      label: tr(lang, `阶段 ${nextNum}`, `階段 ${nextNum}`, `Phase ${nextNum}`),
      startDate: todayIso(),
    };
    const nextPhases = [...editing.phases, nextPhase];
    setEditing({ ...editing, phases: nextPhases });
    setExpandedPhaseIdx(nextPhases.length - 1);
  };

  const updatePhase = (idx: number, patch: Partial<ProductPhase>) => {
    if (!editing) return;
    const nextPhases = editing.phases.map((ph, i) => (i === idx ? { ...ph, ...patch } : ph));
    setEditing({ ...editing, phases: nextPhases });
  };

  const removePhase = (idx: number) => {
    if (!editing) return;
    setEditing({ ...editing, phases: editing.phases.filter((_, i) => i !== idx) });
    if (expandedPhaseIdx === idx) setExpandedPhaseIdx(null);
    else if (expandedPhaseIdx !== null && expandedPhaseIdx > idx) {
      setExpandedPhaseIdx(expandedPhaseIdx - 1);
    }
  };

  const parseOptNumber = (raw: string): number | undefined => {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    const n = parseFloat(trimmed);
    return Number.isFinite(n) ? n : undefined;
  };

  const addTxRow = () => {
    if (!editing) return;
    const next: CashFlowItem = {
      id: generateUniqueId('TX'),
      date: todayIso(),
      type: 'deposit',
      amount: 0,
      note: '',
    };
    setEditing({ ...editing, transactions: [...editing.transactions, next] });
  };

  const updateTx = (idx: number, patch: Partial<CashFlowItem>) => {
    if (!editing) return;
    const list = editing.transactions.map((tx, i) => (i === idx ? { ...tx, ...patch } : tx));
    setEditing({ ...editing, transactions: list });
  };

  const removeTx = (idx: number) => {
    if (!editing) return;
    setEditing({
      ...editing,
      transactions: editing.transactions.filter((_, i) => i !== idx),
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[1.35rem] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-tight">
            {t('productListTitle')}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-tertiary)]">
            {tr(
              lang,
              `${products.length} 个实盘产品（支持自定义类别、基准指数、现金标识与阶段切分）`,
              `${products.length} 個實盤產品（支援自訂類別、基準指數、現金標識與階段切分）`,
              `${products.length} live products (custom categories, benchmarks, cash flags, and operating phases)`
            )}
          </p>
        </div>
        <button type="button" onClick={openNew} className="kh-btn kh-btn-primary">
          <Plus size={15} />
          <span>{t('addProduct')}</span>
        </button>
      </div>

      <section className="kh-card p-5 sm:p-6">
        <div className="overflow-x-auto">
          <table className="kh-table">
            <thead>
              <tr>
                <th>{t('productName')}</th>
                <th>{t('status')}</th>
                <th>{t('category')}</th>
                <th className="text-right">{tr(lang, '当期投入', '當期投入', 'Stage Capital')}</th>
                <th className="text-right">{t('marketValue')}</th>
                <th className="text-right">{tr(lang, '当期净值', '當期淨值', 'Stage NAV')}</th>
                <th className="text-right">{t('cumulativeNav')}</th>
                <th className="text-right">{tr(lang, '当期收益', '當期收益', 'Stage Return')}</th>
                <th className="text-right">
                  {tr(lang, `当期${t('maxDrawdown')}`, `當期${t('maxDrawdown')}`, `Stage ${t('maxDrawdown')}`)}
                </th>
                <th className="text-right">{t('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const pa = computeProductAnalytics(p, data.profitRecords);
                const catKey = CATEGORIES.find((c) => c.value === p.category)?.key || 'catOther';
                const st = statusMeta(pa.status);
                const targetProd = p.transition?.targetProductId
                  ? products.find((item) => item.id === p.transition?.targetProductId)
                  : null;
                return (
                  <tr key={p.id} style={{ opacity: pa.isClosed ? 0.82 : 1 }}>
                    <td>
                      <div className="font-semibold text-[var(--text-primary)]">
                        {localizeProductName(p.name, lang)}
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--text-tertiary)]">
                        {localizePlatformName(p.platform, lang)}
                        {targetProd && (
                          <span className="ml-1.5 font-medium text-[var(--brand)]">
                            · {t('rotationRedirectedTo')} →{' '}
                            {localizePlatformName(targetProd.platform, lang)} ·{' '}
                            {localizeProductName(targetProd.name, lang)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className="kh-status-dot" style={{ color: st.color }}>
                        {st.label}
                      </span>
                    </td>
                    <td>
                      <span className="text-xs text-[var(--text-secondary)]">{t(catKey)}</span>
                    </td>
                    <td className="num text-right">
                      <div>{fmtCurrencyCompact(pa.currentPhaseInvested, lang)}</div>
                      {(pa.isClosed || pa.isWindingDown) && (
                        <div className="text-[0.68rem] text-[var(--text-tertiary)]">
                          {tr(lang, '历史原投入', '歷史原投入', 'Orig. Capital')}{' '}
                          {fmtCurrencyCompact(pa.basePrincipal, lang)}
                        </div>
                      )}
                    </td>
                    <td className="num text-right font-semibold">
                      <div>{fmtCurrency(pa.latestValue)}</div>
                      {pa.isWindingDown && p.transition && (
                        <div className="text-[0.68rem] font-normal text-[var(--text-tertiary)]">
                          {t('valueInclTransferred')}{' '}
                          {fmtCurrencyCompact(pa.totalValueWithTransferred, lang)}
                        </div>
                      )}
                    </td>
                    <td className="num text-right font-semibold">{fmtNav(pa.currentPhaseUnitNav)}</td>
                    <td className="num text-right text-[var(--text-secondary)]">
                      {fmtNav(
                        pa.totalExtractedProfit > 0 ? pa.latestCumulativeNav : pa.displayUnitNav
                      )}
                    </td>
                    <td
                      className="num text-right font-semibold"
                      style={{
                        color: pa.currentPhaseReturn >= 0 ? 'var(--up)' : 'var(--down)',
                      }}
                    >
                      {fmtSignedPct(pa.currentPhaseReturn)}
                      {pa.currentPhaseDrawdownIsNotional && (
                        <div className="text-[0.66rem] font-normal text-[var(--text-tertiary)]">
                          {t('notionalBasis')}
                        </div>
                      )}
                    </td>
                    <td className="num text-right text-[var(--text-secondary)]">
                      <div className="font-semibold text-[var(--text-primary)]">
                        -{fmtPct(pa.currentPhaseMaxDrawdown)}
                      </div>
                      {pa.currentPhase && (
                        <div className="text-[0.68rem] text-[var(--text-tertiary)]">
                          {pa.currentPhaseDrawdownIsNotional
                            ? t('currentPhaseNotionalTag')
                            : t('currentPhaseTag')}
                        </div>
                      )}
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {onInspectProduct && p.category !== 'cash' && (
                          <button
                            type="button"
                            onClick={() => onInspectProduct(p.id)}
                            className="kh-btn kh-btn-ghost kh-btn-sm"
                          >
                            <Eye size={13} />
                            <span>{t('viewDetail')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="kh-btn kh-btn-ghost kh-btn-sm"
                        >
                          <Pencil size={13} />
                          <span>{t('edit')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          className="kh-btn kh-btn-danger kh-btn-sm"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {editing && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setEditing(null)}
        >
          <div
            className="kh-card w-full max-w-2xl max-h-[88vh] overflow-y-auto p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {isNew ? t('addProduct') : `${t('edit')} · ${editing.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="bg-transparent border-0 text-[var(--text-secondary)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    {t('productName')}
                  </label>
                  <input
                    type="text"
                    className="kh-input"
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    {t('platform')}
                  </label>
                  <input
                    type="text"
                    className="kh-input"
                    value={editing.platform}
                    onChange={(e) => setEditing({ ...editing, platform: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    {t('category')}
                  </label>
                  <select
                    className="kh-input"
                    value={editing.category}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        category: e.target.value as AssetCategory,
                        excludeFromRiskTotal: e.target.value === 'cash',
                      })
                    }
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {t(c.key)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    {tr(lang, '对标基准指数', '對標基準指數', 'Benchmark Index')}
                  </label>
                  <select
                    className="kh-input"
                    value={editing.benchmarkId || ''}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        benchmarkId: (e.target.value || null) as BenchmarkId | null,
                      })
                    }
                  >
                    <option value="">{tr(lang, '无', '無', 'None')}</option>
                    <option value="csi1000">{t('benchmarkCsi1000')}</option>
                    <option value="cta">{t('benchmarkCta')}</option>
                    <option value="hs300">{t('benchmarkHs300')}</option>
                    <option value="citicComposite" title={t('benchmarkCiticCompositeDetail')}>
                      {t('benchmarkCiticComposite')}
                    </option>
                    <option value="zhongtaiComposite" title={t('benchmarkZhongtaiCompositeDetail')}>
                      {t('benchmarkZhongtaiComposite')}
                    </option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    {tr(lang, '产品状态', '產品狀態', 'Product Status')}
                  </label>
                  <select
                    className="kh-input"
                    value={editing.status}
                    onChange={(e) => {
                      const nextStatus = e.target.value as ProductStatus;
                      setEditing({
                        ...editing,
                        status: nextStatus,
                        closedAt:
                          nextStatus === 'closed' ? editing.closedAt || todayIso() : null,
                      });
                    }}
                  >
                    <option value="active">{t('statusActive')}</option>
                    <option value="winding_down">{t('statusWindingDown')}</option>
                    <option value="closed">{t('statusClosed')}</option>
                  </select>
                </div>
                {editing.status === 'closed' && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                      {t('closedDateLabel')}
                    </label>
                    <input
                      type="date"
                      className="kh-input num"
                      value={editing.closedAt || ''}
                      onChange={(e) =>
                        setEditing({ ...editing, closedAt: e.target.value || null })
                      }
                    />
                  </div>
                )}
                {editing.status !== 'active' && (
                  <div className="sm:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-2 kh-subcard p-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                        {t('rotationRedirectedTo')}（{tr(lang, '目标产品', '目標產品', 'Target')}）
                      </label>
                      <select
                        className="kh-input h-9 text-xs"
                        value={editing.transition?.targetProductId || ''}
                        onChange={(e) => {
                          const targetId = e.target.value;
                          if (!targetId) {
                            setEditing({ ...editing, transition: null });
                          } else {
                            setEditing({
                              ...editing,
                              transition: {
                                targetProductId: targetId,
                                date: editing.transition?.date || editing.closedAt || todayIso(),
                                amount: editing.transition?.amount || 0,
                                mode: editing.status === 'closed' ? 'full' : 'partial',
                                basePrincipal: editing.transition?.basePrincipal,
                                note: editing.transition?.note || '',
                                tranches: editing.transition?.tranches || [],
                              },
                            });
                          }
                        }}
                      >
                        <option value="">{tr(lang, '无转投关联', '無轉投關聯', 'No rotation link')}</option>
                        {products
                          .filter((item) => item.id !== editing.id && item.status !== 'closed')
                          .map((item) => (
                            <option key={item.id} value={item.id}>
                              {localizePlatformName(item.platform, lang)} ·{' '}
                              {localizeProductName(item.name, lang)}
                            </option>
                          ))}
                      </select>
                    </div>
                    {editing.transition && (
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                          {t('transferredOutLabel')} (¥)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          className="kh-input h-9 text-xs num"
                          value={editing.transition.amount}
                          onChange={(e) =>
                            setEditing({
                              ...editing,
                              transition: {
                                ...editing.transition!,
                                amount: parseFloat(e.target.value) || 0,
                              },
                            })
                          }
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t('note')}
                </label>
                <textarea
                  rows={2}
                  className="kh-input"
                  value={editing.notes}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                />
              </div>

              {/* 运行阶段配置 (phases) */}
              <div className="kh-subcard p-3.5">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {t('phasesSectionTitle')} ({editing.phases.length})
                  </span>
                  <button
                    type="button"
                    onClick={addPhaseRow}
                    className="kh-btn kh-btn-ghost kh-btn-sm"
                  >
                    <Plus size={13} />
                    <span>{t('addPhaseBtn')}</span>
                  </button>
                </div>

                {editing.phases.length === 0 ? (
                  <p className="text-xs text-[var(--text-tertiary)]">{t('noPhasesHint')}</p>
                ) : (
                  <div className="flex flex-col gap-2 max-h-[280px] overflow-y-auto">
                    {editing.phases.map((ph, idx) => {
                      const isExpanded = expandedPhaseIdx === idx;
                      return (
                        <div
                          key={`${ph.id}-${idx}`}
                          className="kh-squircle rounded-[10px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
                        >
                          <div className="flex items-start sm:items-center justify-between gap-2 px-3 py-2">
                            <button
                              type="button"
                              onClick={() => setExpandedPhaseIdx(isExpanded ? null : idx)}
                              className="flex flex-1 flex-wrap items-center gap-x-2 gap-y-1 min-w-0 bg-transparent border-0 p-0 text-left cursor-pointer"
                            >
                              {isExpanded ? (
                                <ChevronUp size={14} className="shrink-0 text-[var(--text-tertiary)]" />
                              ) : (
                                <ChevronDown size={14} className="shrink-0 text-[var(--text-tertiary)]" />
                              )}
                              <span className="num rounded-[5px] bg-[var(--brand-soft)] px-1.5 py-0.5 text-[0.68rem] font-semibold text-[var(--brand)] shrink-0">
                                {ph.id || `#${idx + 1}`}
                              </span>
                              <span className="text-xs font-semibold text-[var(--text-primary)] break-words min-w-0">
                                {localizePhaseLabel(ph, lang) || '-'}
                              </span>
                              <span className="num text-[0.68rem] text-[var(--text-tertiary)] w-full sm:w-auto sm:ml-auto pl-5 sm:pl-0">
                                {ph.startDate || '-'} ~ {ph.endDate || tr(lang, '至今', '至今', 'Now')}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => removePhase(idx)}
                              className="kh-btn kh-btn-danger kh-btn-sm shrink-0"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-2)]/50 p-3 flex flex-col gap-2.5">
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                <div>
                                  <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                                    {t('phaseIdLabel')}
                                  </label>
                                  <input
                                    type="text"
                                    className="kh-input h-8 text-xs num"
                                    value={ph.id}
                                    onChange={(e) => updatePhase(idx, { id: e.target.value })}
                                    required
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                                    {t('phaseStartLabel')}
                                  </label>
                                  <input
                                    type="date"
                                    className="kh-input h-8 text-xs num"
                                    value={ph.startDate || ''}
                                    onChange={(e) =>
                                      updatePhase(idx, { startDate: e.target.value || undefined })
                                    }
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                                    {t('phaseEndLabel')}
                                  </label>
                                  <input
                                    type="date"
                                    className="kh-input h-8 text-xs num"
                                    value={ph.endDate || ''}
                                    onChange={(e) =>
                                      updatePhase(idx, { endDate: e.target.value || undefined })
                                    }
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                <div>
                                  <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                                    {t('phaseNameZhLabel')}
                                  </label>
                                  <input
                                    type="text"
                                    className="kh-input h-8 text-xs"
                                    value={ph.label}
                                    onChange={(e) => updatePhase(idx, { label: e.target.value })}
                                    required
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                                    {t('phaseNameHantLabel')}
                                  </label>
                                  <input
                                    type="text"
                                    className="kh-input h-8 text-xs"
                                    value={ph.labelHant || ''}
                                    onChange={(e) =>
                                      updatePhase(idx, { labelHant: e.target.value || undefined })
                                    }
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                                    {t('phaseNameEnLabel')}
                                  </label>
                                  <input
                                    type="text"
                                    className="kh-input h-8 text-xs"
                                    value={ph.labelEn || ''}
                                    onChange={(e) =>
                                      updatePhase(idx, { labelEn: e.target.value || undefined })
                                    }
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                <div>
                                  <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                                    {t('phaseOwnerPrincipalLabel')}
                                  </label>
                                  <input
                                    type="number"
                                    step="0.01"
                                    className="kh-input h-8 text-xs num"
                                    value={ph.ownerPrincipal ?? ''}
                                    onChange={(e) =>
                                      updatePhase(idx, {
                                        ownerPrincipal: parseOptNumber(e.target.value),
                                      })
                                    }
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                                    {t('phaseManagerMarginLabel')}
                                  </label>
                                  <input
                                    type="number"
                                    step="0.01"
                                    className="kh-input h-8 text-xs num"
                                    value={ph.managerMargin ?? ''}
                                    onChange={(e) =>
                                      updatePhase(idx, {
                                        managerMargin: parseOptNumber(e.target.value),
                                      })
                                    }
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                                    {t('phaseCompensationLabel')}
                                  </label>
                                  <input
                                    type="number"
                                    step="0.01"
                                    className="kh-input h-8 text-xs num"
                                    value={ph.compensationReceived ?? ''}
                                    onChange={(e) =>
                                      updatePhase(idx, {
                                        compensationReceived: parseOptNumber(e.target.value),
                                      })
                                    }
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                                    {t('phaseSplitRatioLabel')}
                                  </label>
                                  <input
                                    type="text"
                                    className="kh-input h-8 text-xs"
                                    placeholder="50% / 50%"
                                    value={ph.profitSplitRatio || ''}
                                    onChange={(e) =>
                                      updatePhase(idx, {
                                        profitSplitRatio: e.target.value || undefined,
                                      })
                                    }
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-2">
                                <div>
                                  <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                                    {t('capitalStructureLabel')}
                                  </label>
                                  <input
                                    type="text"
                                    className="kh-input h-8 text-xs"
                                    value={ph.capitalStructure || ''}
                                    onChange={(e) =>
                                      updatePhase(idx, {
                                        capitalStructure: e.target.value || undefined,
                                      })
                                    }
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                                    {t('cooperationTermsLabel')}
                                  </label>
                                  <input
                                    type="text"
                                    className="kh-input h-8 text-xs"
                                    value={ph.cooperationTerms || ''}
                                    onChange={(e) =>
                                      updatePhase(idx, {
                                        cooperationTerms: e.target.value || undefined,
                                      })
                                    }
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-[0.68rem] font-semibold text-[var(--text-tertiary)]">
                                    {t('phaseStatusNoteLabel')}
                                  </label>
                                  <input
                                    type="text"
                                    className="kh-input h-8 text-xs"
                                    value={ph.statusNote || ''}
                                    onChange={(e) =>
                                      updatePhase(idx, {
                                        statusNote: e.target.value || undefined,
                                      })
                                    }
                                  />
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 出入金明细 */}
              <div className="kh-subcard p-3.5">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {tr(lang, '产品资金池出入金记录', '產品資金池出入金紀錄', 'Product Pool Cash Flows')} ({editing.transactions.length})
                  </span>
                  <button
                    type="button"
                    onClick={addTxRow}
                    className="kh-btn kh-btn-ghost kh-btn-sm"
                  >
                    <Plus size={13} />
                    <span>{t('add')}</span>
                  </button>
                </div>
                <div className="flex flex-col gap-2 max-h-[220px] overflow-y-auto">
                  {editing.transactions.map((tx, idx) => (
                    <div
                      key={tx.id || idx}
                      className="grid grid-cols-2 sm:grid-cols-[90px_130px_1fr_1fr_auto] gap-2 items-center"
                    >
                      <select
                        className="kh-input h-8 text-xs"
                        value={tx.type}
                        onChange={(e) =>
                          updateTx(idx, { type: e.target.value as 'deposit' | 'withdrawal' })
                        }
                      >
                        <option value="deposit">{t('deposit')}</option>
                        <option value="withdrawal">{t('withdrawal')}</option>
                      </select>
                      <input
                        type="date"
                        className="kh-input h-8 text-xs num"
                        value={tx.date}
                        onChange={(e) => updateTx(idx, { date: e.target.value })}
                      />
                      <input
                        type="number"
                        step="0.01"
                        className="kh-input h-8 text-xs num"
                        value={tx.amount}
                        onChange={(e) => updateTx(idx, { amount: parseFloat(e.target.value) || 0 })}
                      />
                      <div className="flex items-center gap-2 sm:contents">
                        <input
                          type="text"
                          className="kh-input h-8 text-xs flex-1"
                          placeholder={t('note')}
                          value={tx.note}
                          onChange={(e) => updateTx(idx, { note: e.target.value })}
                        />
                        <button
                          type="button"
                          onClick={() => removeTx(idx)}
                          className="kh-btn kh-btn-danger kh-btn-sm shrink-0"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="kh-btn kh-btn-ghost"
                >
                  {t('cancel')}
                </button>
                <button type="submit" className="kh-btn kh-btn-primary">
                  {t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
