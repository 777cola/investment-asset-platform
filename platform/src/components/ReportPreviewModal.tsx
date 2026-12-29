import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileText, Printer, X } from 'lucide-react';
import {
  buildDailyReportModel,
  buildWeeklyReportModel,
  renderDailyReportHtml,
  renderWeeklyReportHtml,
} from '../core/reports';
import type { InvestorSliceV2, PlatformDataV2 } from '../core/schema';
import type { Lang } from '../i18n/dict';
import { tr } from '../i18n/localize';

type ReportPreviewModalProps =
  | {
      mode: 'daily';
      slice: InvestorSliceV2;
      lang: Lang;
      onClose: () => void;
    }
  | {
      mode: 'weekly';
      data: PlatformDataV2;
      lang: Lang;
      onClose: () => void;
    };

export function ReportPreviewModal(props: ReportPreviewModalProps) {
  const { lang, onClose } = props;
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const defaultDate =
    props.mode === 'weekly'
      ? props.data.snapshotDate || new Date().toISOString().slice(0, 10)
      : props.slice.investor.demo
        ? props.slice.investor.lastReview || props.slice.snapshotDate
        : props.slice.snapshotDate;

  const [asOfDate, setAsOfDate] = useState<string>(defaultDate);
  const [adminNote, setAdminNote] = useState<string>('');

  const { html, fileName, modalTitle, subtitle } = useMemo(() => {
    const portalUrl =
      typeof window !== 'undefined' && window.location.origin.startsWith('http')
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://investment.qijunhao.xyz/app.html';

    if (props.mode === 'daily') {
      const model = buildDailyReportModel(props.slice, { lang, asOfDate, portalUrl });
      return {
        html: renderDailyReportHtml(model),
        fileName: `${model.asOfDate}_${model.investorName}_投资日报.html`,
        modalTitle: tr(
          lang,
          `投资日报预览 · ${model.investorName}`,
          `投資日報預覽 · ${model.investorName}`,
          `Daily Report Preview · ${model.investorName}`
        ),
        subtitle: tr(
          lang,
          `单页 A4 精简版 · 数据基准日 ${model.asOfDate}`,
          `單頁 A4 精簡版 · 數據基準日 ${model.asOfDate}`,
          `Single-page A4 Brief · As of ${model.asOfDate}`
        ),
      };
    }

    const model = buildWeeklyReportModel(props.data, {
      lang,
      asOfDate,
      adminNote,
      portalUrl,
    });
    return {
      html: renderWeeklyReportHtml(model),
      fileName: `${model.weekEnd}_管理人投资周报.html`,
      modalTitle: tr(lang, '管理人投资周报预览', '管理人投資週報預覽', 'Weekly Manager Report Preview'),
      subtitle: tr(
        lang,
        `双页 A4 决策简报 · 周期 ${model.weekStart} ~ ${model.weekEnd}`,
        `雙頁 A4 決策簡報 · 週期 ${model.weekStart} ~ ${model.weekEnd}`,
        `2-Page A4 Executive Brief · ${model.weekStart} ~ ${model.weekEnd}`
      ),
    };
  }, [props, lang, asOfDate, adminNote]);

  const handlePrintPdf = () => {
    const win = iframeRef.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
      return;
    }
    const popup = window.open('', '_blank');
    if (!popup) return;
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    popup.focus();
    setTimeout(() => popup.print(), 250);
  };

  const handleDownloadHtml = () => {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const modalNode = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-2.5 sm:p-6 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="kh-card flex h-[92vh] w-full max-w-4xl flex-col overflow-hidden p-0">
        {/* 顶部工具栏 */}
        <div className="flex flex-col gap-2.5 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
          <div className="flex items-start justify-between gap-2.5 min-w-0 sm:items-center">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--brand-soft)] text-[var(--brand)]">
                <FileText size={16} />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold leading-snug text-[var(--text-primary)] break-words">
                  {modalTitle}
                </h3>
                <p className="text-xs leading-snug text-[var(--text-tertiary)] break-words">
                  {subtitle}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="kh-btn kh-btn-ghost sm:hidden min-h-[38px] w-[38px] shrink-0 px-0"
            >
              <X size={16} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="kh-btn kh-btn-ghost min-h-[38px] flex-1 sm:flex-none px-3 text-xs"
            >
              <Download size={14} />
              <span>{tr(lang, '保存 HTML', '儲存 HTML', 'Save HTML')}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="kh-btn kh-btn-primary min-h-[38px] flex-1 sm:flex-none px-3 text-xs"
            >
              <Printer size={14} />
              <span>{tr(lang, '导出 / 打印 PDF', '匯出 / 列印 PDF', 'Print / Save PDF')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="kh-btn kh-btn-ghost hidden sm:inline-flex min-h-[38px] w-[38px] px-0"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* 周报专属参数条：截止日期 + 管理人周记 */}
        {props.mode === 'weekly' && (
          <div className="grid grid-cols-1 gap-3 border-b border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 sm:grid-cols-[170px_1fr] sm:px-5">
            <div>
              <label className="mb-1 block text-[0.7rem] font-semibold text-[var(--text-tertiary)]">
                {tr(lang, '周报截止日期', '週報截止日期', 'Week Ending Date')}
              </label>
              <input
                type="date"
                className="kh-input h-9 w-full num text-xs"
                value={asOfDate}
                onChange={(e) => setAsOfDate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-[0.7rem] font-semibold text-[var(--text-tertiary)]">
                {tr(
                  lang,
                  '管理人周记（选填，留空则不在 PDF 中展示）',
                  '管理人週記（選填，留空則不在 PDF 中展示）',
                  'Manager Note (optional, omitted from PDF when blank)'
                )}
              </label>
              <input
                type="text"
                className="kh-input h-9 w-full text-xs"
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder={tr(
                  lang,
                  '例如：本周控制宽基仓位，中信期货等待新策略信号重启...',
                  '例如：本週控制寬基倉位，中信期貨等待新策略訊號重啟...',
                  'e.g. Trimmed index exposure; Citic futures awaiting restart signal...'
                )}
              />
            </div>
          </div>
        )}

        {/* A4 实时预览区 */}
        <div className="flex-1 overflow-auto bg-[var(--bg-subtle)] p-2.5 sm:p-6">
          <div className="kh-squircle mx-auto w-full max-w-[794px] overflow-hidden rounded-[10px] sm:rounded-[12px] border border-[var(--border-strong)] bg-white shadow-lg">
            <iframe
              ref={iframeRef}
              title={modalTitle}
              srcDoc={html}
              className="h-[74vh] w-full border-0 bg-white"
            />
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
