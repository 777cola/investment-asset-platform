import { useMemo, useState } from 'react';
import { Bell, CheckSquare, Clock, Download, FileText, Square } from 'lucide-react';
import { ReportPreviewModal } from './ReportPreviewModal';
import { buildInvestorSlice } from '../core/vault';
import { triggerDownloadBlob } from '../core/storage';
import { resolveInvestorRole, type PlatformDataV2 } from '../core/schema';
import type { I18nKey, Lang } from '../i18n/dict';
import { localizeInvestorName, tr } from '../i18n/localize';

interface DailyReportPushCardProps {
  data: PlatformDataV2;
  onUpdateData: (updater: (prev: PlatformDataV2) => PlatformDataV2, message?: string) => void;
  lang: Lang;
  t: (key: I18nKey) => string;
}

export function DailyReportPushCard({
  data,
  onUpdateData,
  lang,
  t,
}: DailyReportPushCardProps) {
  const [previewDailyInvestorId, setPreviewDailyInvestorId] = useState<string | null>(null);
  const [previewWeekly, setPreviewWeekly] = useState(false);

  const realInvestors = useMemo(() => data.investors.filter((i) => !i.demo), [data.investors]);

  const subs = data.settings.reportSubscriptions ?? {
    dailyInvestorIds: ['007', '001', '002'],
    includeFridayWeekly: true,
    sendTime: '19:00',
    language: 'zh' as const,
  };

  const enabledCount = realInvestors.filter((inv) => subs.dailyInvestorIds.includes(inv.id)).length;

  const updateSubs = (
    patch: Partial<typeof subs>,
    toastMsg: string
  ) => {
    onUpdateData(
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          reportSubscriptions: {
            ...subs,
            ...patch,
          },
        },
      }),
      toastMsg
    );
  };

  const toggleInvestor = (investorId: string) => {
    const set = new Set(subs.dailyInvestorIds);
    const willEnable = !set.has(investorId);
    if (willEnable) set.add(investorId);
    else set.delete(investorId);
    const nextIds = realInvestors.map((i) => i.id).filter((id) => set.has(id));
    const inv = realInvestors.find((i) => i.id === investorId);
    const invLabel = inv ? localizeInvestorName(inv.name, lang) : `#${investorId}`;
    updateSubs(
      { dailyInvestorIds: nextIds },
      willEnable
        ? tr(
            lang,
            `已为 ${invLabel} 开启每日微信日报推送`,
            `已為 ${invLabel} 開啟每日微信日報推送`,
            `Enabled daily WeChat report for ${invLabel}`
          )
        : tr(
            lang,
            `已为 ${invLabel} 关闭每日微信日报推送`,
            `已為 ${invLabel} 關閉每日微信日報推送`,
            `Disabled daily WeChat report for ${invLabel}`
          )
    );
  };

  const handleSelectAll = () => {
    updateSubs(
      { dailyInvestorIds: realInvestors.map((i) => i.id) },
      tr(
        lang,
        `已全选 ${realInvestors.length} 位投资人接收每日微信日报`,
        `已全選 ${realInvestors.length} 位投資人接收每日微信日報`,
        `Enabled daily WeChat reports for all ${realInvestors.length} investors`
      )
    );
  };

  const handleClearAll = () => {
    updateSubs(
      { dailyInvestorIds: [] },
      tr(lang, '已清空每日日报推送名单', '已清空每日日報推送名單', 'Cleared daily report recipients')
    );
  };

  const handleExportReportConfig = () => {
    const payload = {
      dailyInvestorIds: subs.dailyInvestorIds,
      includeFridayWeekly: subs.includeFridayWeekly,
      sendTime: subs.sendTime || '19:00',
      language: subs.language || 'zh',
      wechatTarget: 'weixin',
      wecomWebhookUrl: '',
      archiveRoot: '/Users/qjh/Library/Mobile Documents/com~apple~CloudDocs/QI JUNHAO/投资/投资日报与周报',
      updatedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    triggerDownloadBlob(blob, 'daily-report-config.json');
  };

  const previewSlice = useMemo(() => {
    if (!previewDailyInvestorId) return null;
    const inv = data.investors.find((i) => i.id === previewDailyInvestorId);
    return inv ? buildInvestorSlice(data, inv) : null;
  }, [data, previewDailyInvestorId]);

  const roleShortLabel = (inv: (typeof realInvestors)[number]) => {
    const role = resolveInvestorRole(inv);
    if (role === 'fixed_protected') return { label: t('investorRoleProtected'), color: 'var(--up)' };
    if (role === 'aggregate') return { label: t('investorRoleAggregate'), color: 'var(--orange-500)' };
    return { label: t('investorRoleSelf'), color: 'var(--brand)' };
  };

  return (
    <>
      <section className="kh-card p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Bell size={16} className="text-[var(--brand)] shrink-0" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                {tr(
                  lang,
                  '每日投资日报 · 微信推送名单设置',
                  '每日投資日報 · 微信推送名單設定',
                  'Daily Report Subscriptions · WeChat Push'
                )}
              </h2>
              <span className="num rounded-[6px] bg-[var(--brand-soft)] px-2 py-0.5 text-[0.7rem] font-semibold text-[var(--brand)]">
                {tr(
                  lang,
                  `已选 ${enabledCount} / ${realInvestors.length} 位`,
                  `已選 ${enabledCount} / ${realInvestors.length} 位`,
                  `${enabledCount} / ${realInvestors.length} Enabled`
                )}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              {tr(
                lang,
                `勾选需要每个交易日 ${subs.sendTime || '19:00'} 自动生成 PDF 并通过微信推送给您的投资人，也可以随时预览单人日报或导出配置文件。`,
                `勾選需要每個交易日 ${subs.sendTime || '19:00'} 自動產生 PDF 並透過微信推送給您的投資人，也可以隨時預覽單人日報或匯出設定檔。`,
                `Select which investors receive an automated ${subs.sendTime || '19:00'} trading-day PDF via WeChat, preview individual reports, or export the local config JSON.`
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSelectAll}
              className="kh-btn kh-btn-ghost kh-btn-sm"
            >
              <CheckSquare size={13} />
              <span>{tr(lang, '全选', '全選', 'Select All')}</span>
            </button>
            <button
              type="button"
              onClick={handleClearAll}
              className="kh-btn kh-btn-ghost kh-btn-sm"
            >
              <Square size={13} />
              <span>{tr(lang, '清空', '清空', 'Clear')}</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewWeekly(true)}
              className="kh-btn kh-btn-ghost kh-btn-sm"
            >
              <FileText size={13} />
              <span>{t('weeklyReportBtn')}</span>
            </button>
            <button
              type="button"
              onClick={handleExportReportConfig}
              className="kh-btn kh-btn-primary kh-btn-sm"
            >
              <Download size={13} />
              <span>
                {tr(lang, '导出推送配置 JSON', '匯出推送設定 JSON', 'Export Config JSON')}
              </span>
            </button>
          </div>
        </div>

        {/* 投资人勾选卡片矩阵 */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 2xl:grid-cols-3">
          {realInvestors.map((inv) => {
            const checked = subs.dailyInvestorIds.includes(inv.id);
            const roleMeta = roleShortLabel(inv);
            return (
              <div
                key={inv.id}
                className="kh-subcard flex items-center justify-between gap-2.5 px-3.5 py-2.5 transition-colors min-w-0"
                style={{
                  borderColor: checked ? 'var(--brand-border)' : 'var(--border-subtle)',
                  background: checked ? 'var(--brand-soft)' : 'var(--surface-2)',
                }}
              >
                <label className="flex flex-1 cursor-pointer items-center gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleInvestor(inv.id)}
                    className="h-4 w-4 shrink-0 accent-[var(--brand)] cursor-pointer"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="text-[0.84rem] font-bold text-[var(--text-primary)] leading-snug">
                        {localizeInvestorName(inv.name, lang)}
                      </span>
                      <span className="num text-[0.7rem] text-[var(--text-tertiary)]">
                        #{inv.id}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.68rem]">
                      <span className="kh-status-dot" style={{ color: roleMeta.color }}>
                        {roleMeta.label}
                      </span>
                      {inv.fixedRate != null && (
                        <span className="num text-[var(--text-tertiary)]">
                          · {(inv.fixedRate * 100).toFixed(2)}%
                        </span>
                      )}
                    </div>
                  </div>
                </label>

                <button
                  type="button"
                  onClick={() => setPreviewDailyInvestorId(inv.id)}
                  className="kh-btn kh-btn-ghost kh-btn-sm shrink-0 px-2.5 text-xs"
                  title={tr(lang, '预览该投资人日报 PDF', '預覽該投資人日報 PDF', 'Preview investor daily PDF')}
                >
                  <FileText size={12} />
                  <span>{tr(lang, '预览', '預覽', 'Preview')}</span>
                </button>
              </div>
            );
          })}
        </div>

        {/* 底部周报与语言选项 + 本地路径说明 */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={subs.includeFridayWeekly}
                onChange={() =>
                  updateSubs(
                    { includeFridayWeekly: !subs.includeFridayWeekly },
                    tr(
                      lang,
                      '已更新周五管理人周报推送开关',
                      '已更新週五管理人週報推送開關',
                      'Updated Friday weekly report toggle'
                    )
                  )
                }
                className="h-4 w-4 shrink-0 accent-[var(--brand)] cursor-pointer"
              />
              <span>
                {tr(
                  lang,
                  '每周五 19:00 附带推送管理人投资周报（双页 PDF）',
                  '每週五 19:00 附帶推送管理人投資週報（雙頁 PDF）',
                  'Include 2-page Admin Weekly Report on Fridays at 19:00'
                )}
              </span>
            </label>

            <div className="inline-flex items-center gap-1.5">
              <Clock size={12} className="text-[var(--text-tertiary)] shrink-0" />
              <span className="text-[var(--text-tertiary)]">
                {tr(lang, '报表语言', '報表語言', 'PDF Lang')}:
              </span>
              <div className="kh-segmented" style={{ padding: '2px', borderRadius: '8px' }}>
                {(['zh', 'zh-hant', 'en'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() =>
                      updateSubs(
                        { language: l },
                        tr(lang, '已切换日报导出语言', '已切換日報匯出語言', 'Updated report language')
                      )
                    }
                    className={`kh-segmented-btn h-6 px-2 text-[0.7rem] ${subs.language === l ? 'is-active' : ''}`}
                    style={{ borderRadius: '6px' }}
                  >
                    {l === 'zh' ? '简' : l === 'zh-hant' ? '繁' : 'EN'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <span className="num text-[0.7rem] text-[var(--text-tertiary)] break-all">
            {tr(
              lang,
              '同步到定时脚本：导出后替换 platform/.local/daily-report-config.json',
              '同步至排程腳本：匯出後替換 platform/.local/daily-report-config.json',
              'For 19:00 automation: replace platform/.local/daily-report-config.json'
            )}
          </span>
        </div>
      </section>

      {previewSlice && (
        <ReportPreviewModal
          mode="daily"
          slice={previewSlice}
          lang={lang}
          onClose={() => setPreviewDailyInvestorId(null)}
        />
      )}

      {previewWeekly && (
        <ReportPreviewModal
          mode="weekly"
          data={data}
          lang={lang}
          onClose={() => setPreviewWeekly(false)}
        />
      )}
    </>
  );
}
