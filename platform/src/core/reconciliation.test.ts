import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  buildFixedInterestTimeline,
  computeInvestorAnalytics,
  computePlatformSummary,
  computeProductAnalytics,
  computeProductPhaseAnalytics,
  computeReconciliationReport,
} from './finance';
import {
  aesGcmDecrypt,
  base64ToBytes,
  bytesToBase64,
  computeLookupHash,
  decryptJsonWithDek,
  deriveKekFromPassword,
} from './crypto';
import {
  EncryptedVaultFileV2Schema,
  InvestorSliceV2Schema,
  PlatformDataV2Schema,
  VaultManifestV2Schema,
  upgradeLegacyToV2,
} from './schema';
import { buildInvestorSlice } from './vault';
import { ADMIN_DRAFT_KEY, mergeAdminDraftIfNewer, saveAdminDraft } from './storage';
import {
  buildDailyReportModel,
  buildWechatDailyDigestText,
  buildWeeklyReportModel,
  renderDailyReportHtml,
  renderWeeklyReportHtml,
} from './reports';
import { createTranslator } from '../i18n/dict';
import { AdminOverview } from '../pages/admin/AdminOverview';
import { AdminInvestors } from '../pages/admin/AdminInvestors';
import { AdminProducts } from '../pages/admin/AdminProducts';
import { AdminValuation } from '../pages/admin/AdminValuation';
import { AdminPayouts } from '../pages/admin/AdminPayouts';
import { AdminVaultPublisher } from '../pages/admin/AdminVaultPublisher';
import { InvestorPortal } from '../pages/investor/InvestorPortal';
import { LoginPage } from '../pages/LoginPage';
import { Shell } from '../components/Shell';
import { ProductDetailView } from '../components/ProductDetailView';

describe('Real latest.json v1 -> v2 migration, vault production audit & i18n SSR', () => {
  const localBackupPath = path.resolve(__dirname, '../../.local/latest.backup.json');
  const legacyPath = fs.existsSync(localBackupPath)
    ? localBackupPath
    : path.resolve(__dirname, '../../../data/latest.json');
  const liveDataDir = path.resolve(__dirname, '../../../data');

  it('deploys zero-plaintext per-user encrypted vault without data/latest.json', () => {
    expect(fs.existsSync(path.join(liveDataDir, 'latest.json'))).toBe(false);

    const manifestPath = path.join(liveDataDir, 'vault', 'manifest.json');
    expect(fs.existsSync(manifestPath)).toBe(true);
    const manifestRaw = fs.readFileSync(manifestPath, 'utf-8');
    const manifest = VaultManifestV2Schema.parse(JSON.parse(manifestRaw));

    expect(manifest.kdf.iterations).toBe(210_000);
    // 禁止清单中泄露任何明文姓名、别名或投资者编号
    for (const forbidden of ['妈妈', '爸爸', '奶奶', '戚俊皓', '布偶7', '总览', 'kitty', 'Wilson', 'inv-002']) {
      expect(manifestRaw).not.toContain(forbidden);
    }

    const uniqueFiles = Array.from(new Set(manifest.slots.map((s) => s.file)));
    expect(uniqueFiles).toHaveLength(6);
    const adminFiles = uniqueFiles.filter((f) => f.startsWith('admin_'));
    const invFiles = uniqueFiles.filter((f) => f.startsWith('inv_'));
    expect(adminFiles).toHaveLength(1);
    expect(invFiles).toHaveLength(5);

    for (const f of uniqueFiles) {
      const fullPath = path.join(liveDataDir, 'vault', f);
      expect(fs.existsSync(fullPath)).toBe(true);
      const parsed = EncryptedVaultFileV2Schema.parse(JSON.parse(fs.readFileSync(fullPath, 'utf-8')));
      expect(parsed.kdf.iterations).toBe(210_000);
    }

    const demoPath = path.join(liveDataDir, 'demo.json');
    expect(fs.existsSync(demoPath)).toBe(true);
    const demoSlice = InvestorSliceV2Schema.parse(JSON.parse(fs.readFileSync(demoPath, 'utf-8')));
    expect(demoSlice.investor.demo).toBe(true);

    // 确认发布入口 app.html 不会覆盖用户保存的繁/英语言偏好
    const rootAppHtml = fs.readFileSync(path.resolve(__dirname, '../../../app.html'), 'utf-8');
    expect(rootAppHtml).not.toContain("localStorage.setItem('cj-lang', 'zh')");
  });

  it('decrypts all 6 live encrypted vault files with strict per-user isolation', async () => {
    if (!fs.existsSync(localBackupPath)) return;
    const raw = JSON.parse(fs.readFileSync(localBackupPath, 'utf-8')) as Record<string, unknown>;
    const v2 = upgradeLegacyToV2(raw);

    const manifestPath = path.join(liveDataDir, 'vault', 'manifest.json');
    const manifest = VaultManifestV2Schema.parse(
      JSON.parse(fs.readFileSync(manifestPath, 'utf-8'))
    );

    // 1) 验证管理员所有登录别名命中且能解出全量数据
    const admin = v2.adminUsers[0];
    expect(admin?.legacyPasswordHash).toBeTruthy();
    const adminAliases = Array.from(
      new Set([admin.username, admin.id, ...(admin.usernames || [])].filter(Boolean))
    );
    let adminFile = '';
    for (const alias of adminAliases) {
      const lookup = await computeLookupHash('admin', alias, manifest.manifestSalt);
      const slot = manifest.slots.find((s) => s.role === 'admin' && s.lookupHash === lookup);
      expect(slot, `missing admin alias slot: ${alias}`).toBeDefined();
      adminFile = slot!.file;
    }
    const adminEnc = EncryptedVaultFileV2Schema.parse(
      JSON.parse(fs.readFileSync(path.join(liveDataDir, 'vault', adminFile), 'utf-8'))
    );
    expect(adminEnc.kdf.input).toBe('sha256-hex');
    const adminKek = await deriveKekFromPassword(
      admin.legacyPasswordHash!,
      base64ToBytes(adminEnc.saltB64),
      adminEnc.kdf.iterations
    );
    const adminDekBytes = await aesGcmDecrypt(
      adminKek,
      base64ToBytes(adminEnc.wrappedDekIvB64),
      base64ToBytes(adminEnc.wrappedDekB64)
    );
    const decryptedAdmin = PlatformDataV2Schema.parse(
      await decryptJsonWithDek(
        bytesToBase64(adminDekBytes),
        adminEnc.payloadIvB64,
        adminEnc.payloadB64
      )
    );
    expect(decryptedAdmin.investors.length).toBe(v2.investors.length);
    expect(decryptedAdmin.products.length).toBe(v2.products.length);

    // 2) 验证全部 5 位真实投资人的每个登录别名均能定位并独立解密，且只含本人切片
    const realInvestors = v2.investors.filter((i) => !i.demo);
    expect(realInvestors).toHaveLength(5);
    for (const inv of realInvestors) {
      expect(inv.legacyPasswordHash).toBeTruthy();
      const aliases = Array.from(
        new Set([inv.id, inv.name, ...(inv.usernames || [])].filter(Boolean))
      );
      let invFile = '';
      for (const alias of aliases) {
        const lookup = await computeLookupHash('investor', alias, manifest.manifestSalt);
        const slot = manifest.slots.find((s) => s.role === 'investor' && s.lookupHash === lookup);
        expect(slot, `missing investor alias slot: ${inv.id}/${alias}`).toBeDefined();
        invFile = slot!.file;
      }
      const invEnc = EncryptedVaultFileV2Schema.parse(
        JSON.parse(fs.readFileSync(path.join(liveDataDir, 'vault', invFile), 'utf-8'))
      );
      const kek = await deriveKekFromPassword(
        inv.legacyPasswordHash!,
        base64ToBytes(invEnc.saltB64),
        invEnc.kdf.iterations
      );
      const dekBytes = await aesGcmDecrypt(
        kek,
        base64ToBytes(invEnc.wrappedDekIvB64),
        base64ToBytes(invEnc.wrappedDekB64)
      );
      const slice = InvestorSliceV2Schema.parse(
        await decryptJsonWithDek(bytesToBase64(dekBytes), invEnc.payloadIvB64, invEnc.payloadB64)
      );
      expect(slice.investor.id).toBe(inv.id);
      expect(slice.investor.legacyPasswordHash).toBe('');
      expect(slice.investor.vault).toBeNull();
      // 严禁任何投资人切片混入其他投资人数据
      const sliceText = JSON.stringify(slice);
      for (const other of realInvestors) {
        if (other.id !== inv.id) {
          expect(sliceText).not.toContain(`"id":"${other.id}"`);
        }
      }
    }
  });

  it('upgrades existing latest.json without NaNs and matches futures Excel adjusted NAV', () => {
    if (!fs.existsSync(legacyPath)) return;
    const raw = JSON.parse(fs.readFileSync(legacyPath, 'utf-8')) as Record<string, unknown>;
    const v2 = upgradeLegacyToV2(raw);

    expect(v2.schemaVersion).toBe(2);
    expect(v2.investors.length).toBeGreaterThan(0);
    expect(v2.products.length).toBeGreaterThan(0);

    const summary = computePlatformSummary(v2);
    expect(Number.isFinite(summary.totalAum)).toBe(true);
    expect(summary.totalRiskInvested).toBeGreaterThan(0);
    expect(summary.totalRiskValue).toBeGreaterThan(0);

    const rows = computeReconciliationReport(v2);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(Number.isFinite(r.v2Valuation)).toBe(true);
      expect(Number.isFinite(r.v2SegmentedInterest)).toBe(true);
    }

    // 校验中信期货大宗商品已合并至原 NEW-1776613360355，12/28 结清转出 ¥428,864.58 至银行现金备用金，三阶段复权净值仍精确不变
    expect(v2.products.find((p) => p.id === 'P-CITIC-COMMODITY')).toBeUndefined();
    const citic = v2.products.find((p) => p.id === 'NEW-1776613360355');
    expect(citic).toBeDefined();
    if (citic) {
      expect(citic.status).toBe('closed');
      expect(citic.closedAt).toBe('2026-12-28');
      expect(citic.transition?.targetProductId).toBe('P-CASH-RESERVE');
      expect(citic.transition?.amount).toBeCloseTo(428864.58, 2);
      expect(citic.phases).toHaveLength(3);
      const ca = computeProductAnalytics(citic, v2.profitRecords);
      // 12/28 结清转出至银行现金备用金后账户现值归零，12/25 结清前含操盘手保本补款 +30,000 为 428,864.58
      expect(ca.isClosed).toBe(true);
      expect(ca.latestValue).toBeCloseTo(0, 2);
      expect(citic.valueHistory.find((pt) => pt.date === '2026-12-25')?.value).toBeCloseTo(428864.58, 2);

      // 阶段一：2026-03-10 -> 2026-03-27 = 1.3779
      const p1Start = ca.navSeries.find((pt) => pt.date === '2026-03-10')!;
      const p1End = ca.navSeries.find((pt) => pt.date === '2026-03-27')!;
      expect(p1End.unitNav / p1Start.unitNav).toBeCloseTo(1.3779, 3);

      // 阶段二：2026-03-30 -> 2026-10-28 = 0.2970
      const p2Start = ca.navSeries.find((pt) => pt.date === '2026-03-30')!;
      const p2End = ca.navSeries.find((pt) => pt.date === '2026-10-28')!;
      expect(p2End.unitNav / p2Start.unitNav).toBeCloseTo(0.297, 3);

      // 阶段三：12/14 停运点 1.0010，12/25 计入保本补款 +30,000 及 12/28 结清转出后复权净值保持 1.0763（零假亏损）
      const p3Start = ca.navSeries.find((pt) => pt.date === '2026-11-11')!;
      const p3Pause = ca.navSeries.find((pt) => pt.date === '2026-12-14')!;
      const p3End = ca.navSeries.at(-1)!;
      expect(p3Pause.unitNav / p3Start.unitNav).toBeCloseTo(1.001, 3);
      expect(p3End.unitNav / p3Start.unitNav).toBeCloseTo(1.0763, 3);

      // 校验中信期货三阶段分阶段利润提取、管理人分成与我方净留存
      const ph1 = computeProductPhaseAnalytics(citic, ca, v2.profitRecords, v2.commissionRecords, 'phase1');
      expect(ph1.extractedProfit).toBe(169337);
      expect(ph1.managerCommission).toBe(35000);
      expect(ph1.ownerRetained).toBe(134337);

      const ph2 = computeProductPhaseAnalytics(citic, ca, v2.profitRecords, v2.commissionRecords, 'phase2');
      expect(ph2.extractedProfit).toBe(92327);
      expect(ph2.managerCommission).toBe(20000);
      expect(ph2.ownerRetained).toBe(72327);

      const ph3 = computeProductPhaseAnalytics(citic, ca, v2.profitRecords, v2.commissionRecords, 'phase3');
      expect(ph3.extractedProfit).toBe(120000);
      expect(ph3.managerCommission).toBe(60000);
      expect(ph3.ownerRetained).toBe(60000);
      expect(ph3.phase?.ownerPrincipal).toBeCloseTo(427213.98, 2);
      expect(ph3.phase?.managerMargin).toBe(70000);
      expect(ph3.phase?.compensationReceived).toBe(30000);

      const phAll = computeProductPhaseAnalytics(citic, ca, v2.profitRecords, v2.commissionRecords, 'all');
      expect(phAll.extractedProfit).toBe(381664);
      expect(phAll.managerCommission).toBe(115000);
      expect(phAll.ownerRetained).toBe(266664);

      // 校验中信期货阶段三最大回撤仍为 -30.73%，而非全周期 -76.48%
      expect(ca.currentPhase?.id).toBe('phase3');
      expect(ca.currentPhaseMaxDrawdown).toBeCloseTo(0.3073, 3);
      expect(ca.displayMaxDrawdown).toBeCloseTo(0.3073, 3);

      expect(v2.benchmarks.citicComposite.length).toBeGreaterThanOrEqual(189);
    }

    // 校验银行账户 · 现金备用金（P-CASH-RESERVE）完整承接中信阶段三转出的 ¥428,864.58 且不计入风险策略总盘
    const cashReserve = v2.products.find((p) => p.id === 'P-CASH-RESERVE');
    expect(cashReserve).toBeDefined();
    if (cashReserve) {
      expect(cashReserve.category).toBe('cash');
      expect(cashReserve.excludeFromRiskTotal).toBe(true);
      expect(cashReserve.status).toBe('active');
      const cashA = computeProductAnalytics(cashReserve, v2.profitRecords);
      expect(cashA.latestValue).toBeCloseTo(428864.58, 2);
      expect(cashA.latestUnitNav).toBeCloseTo(1.0, 6);
      expect(cashA.totalPnl).toBeCloseTo(0, 2);
    }

    // 校验中泰期货宽基：既保留 2026-12-25 历史节点精确一致（0.3406 / 0.9176 / +12.92%），又支持每日增量新交易日动态对账
    const zt = v2.products.find((p) => p.id === 'P-ZHONGTAI-INDEX');
    expect(zt).toBeDefined();
    let ztLatestAlphaStr = '';
    let ztLatestDdStr = '';
    if (zt) {
      const za = computeProductAnalytics(zt, v2.profitRecords);
      expect(za.netInvested).toBeCloseTo(843001, 2);
      const vh1225 = zt.valueHistory.find((pt) => pt.date === '2026-12-25');
      expect(vh1225?.value).toBeCloseTo(520808.04, 2);
      expect(za.latestValue).toBeCloseTo(zt.valueHistory.at(-1)!.value, 2);

      const p2Start = za.navSeries.find((pt) => pt.date === '2026-09-18');
      const p2At1225 = za.navSeries.find((pt) => pt.date === '2026-12-25');
      expect(p2Start).toBeDefined();
      expect(p2At1225).toBeDefined();
      if (p2Start && p2At1225) {
        expect(p2At1225.unitNav / p2Start.unitNav).toBeCloseTo(0.3406, 3);
      }

      expect(v2.benchmarks.zhongtaiComposite.length).toBeGreaterThanOrEqual(65);
      expect(zt.notionalNavHistory?.length).toBeGreaterThanOrEqual(65);
      const notional1225 = zt.notionalNavHistory!.find((pt) => pt.date === '2026-12-25')!.value;
      const bench1225 = v2.benchmarks.zhongtaiComposite.find((pt) => pt.date === '2026-12-25')!.value;
      expect(notional1225).toBeCloseTo(0.917553, 4);
      expect(notional1225 - bench1225).toBeCloseTo(0.1292, 3);

      const lastNotionalPt = zt.notionalNavHistory!.at(-1)!;
      const lastBenchPt =
        v2.benchmarks.zhongtaiComposite.find((pt) => pt.date === lastNotionalPt.date) ||
        v2.benchmarks.zhongtaiComposite.at(-1)!;
      const latestAlphaPct = (lastNotionalPt.value - lastBenchPt.value) * 100;
      ztLatestAlphaStr = `${latestAlphaPct >= 0 ? '+' : ''}${latestAlphaPct.toFixed(2)}%`;

      // 校验中泰期货当前阶段（第二阶段）最大回撤按名义去杠杆口径而非保证金全周期 -79.88%
      expect(za.currentPhase?.id).toBe('phase2');
      expect(za.currentPhaseDrawdownIsNotional).toBe(true);
      expect(za.currentPhaseMaxDrawdown).toBeGreaterThanOrEqual(0.202);
      expect(za.currentPhaseMaxDrawdown).toBeLessThan(0.5);
      expect(za.displayMaxDrawdown).toBeCloseTo(za.currentPhaseMaxDrawdown, 4);
      ztLatestDdStr = `-${(za.currentPhaseMaxDrawdown * 100).toFixed(2)}%`;
    }

    // 校验招商银行基金已于 2026-11-27 清盘、已实现亏损 -79,000 (-15.80%)、全部 421,000 转投中泰期货
    const cmb = v2.products.find((p) => p.id === 'NEW-1776613419305');
    expect(cmb).toBeDefined();
    if (cmb) {
      expect(cmb.status).toBe('closed');
      expect(cmb.closedAt).toBe('2026-11-27');
      expect(cmb.transition?.targetProductId).toBe('P-ZHONGTAI-INDEX');
      expect(cmb.transition?.amount).toBe(421000);
      const cmbA = computeProductAnalytics(cmb, v2.profitRecords);
      expect(cmbA.isClosed).toBe(true);
      expect(cmbA.latestValue).toBe(0);
      expect(cmbA.totalDeposits).toBe(500000);
      expect(cmbA.totalWithdrawals).toBe(421000);
      expect(cmbA.totalPnl).toBe(-79000);
      expect(cmbA.simpleReturn).toBeCloseTo(-0.158, 4);
      expect(cmbA.displayUnitNav).toBeCloseTo(0.842, 4);
      expect(cmbA.displayReturn).toBeCloseTo(-0.158, 4);
    }

    // 校验东方财富股票已近乎封盘（基准投入 500,000，转出 360,000 至中泰期货，按累计亏损 -100,000 核定尾仓 40,000，含转出总值 400,000，对外净值 0.8000 / -20.00%）
    const em = v2.products.find((p) => p.id === 'NEW-1776613390872');
    expect(em).toBeDefined();
    if (em) {
      expect(em.status).toBe('winding_down');
      expect(em.transition?.targetProductId).toBe('P-ZHONGTAI-INDEX');
      expect(em.transition?.amount).toBe(360000);
      const emA = computeProductAnalytics(em, v2.profitRecords);
      expect(emA.basePrincipal).toBe(500000);
      expect(emA.latestValue).toBe(40000);
      expect(emA.totalValueWithTransferred).toBe(400000);
      expect(emA.totalPnl).toBe(-100000);
      expect(emA.simpleReturn).toBeCloseTo(-0.2, 4);
      expect(emA.displayUnitNav).toBeCloseTo(0.8, 4);
      expect(emA.displayReturn).toBeCloseTo(-0.2, 4);
      expect(emA.navSeries[0].displayNav).toBeCloseTo(1.0, 4);
    }

    // 校验已移除旧版 100 万现金占位项，总管理资产 = 风险盘（中泰 + 东财尾仓）+ 银行现金备用金（428,864.58）严格守恒
    const ztLatestVal = zt ? computeProductAnalytics(zt, v2.profitRecords).latestValue : 0;
    expect(v2.products.find((p) => p.id === 'NEW-1776708153737')).toBeUndefined();
    expect(summary.cashReserveValue).toBeCloseTo(428864.58, 2);
    expect(summary.totalRiskValue).toBeCloseTo(ztLatestVal + 40000, 2);
    expect(summary.totalAum).toBeCloseTo(summary.totalRiskValue + summary.cashReserveValue, 2);
    expect(summary.totalAum).toBeCloseTo(ztLatestVal + 40000 + 428864.58, 2);
    expect(summary.totalExtractedProfit).toBe(381664);
    expect(summary.totalCommissionPaid).toBe(115000);

    // 校验平台总览不重复计算已清盘产品（招商银行基金 + 中信期货）、正确汇总 4 位资金出资人与保本负债
    expect(summary.closedProductCount).toBe(2);
    expect(summary.closedRealizedPnl).toBeCloseTo(-79000 - 745228.48, 2);
    expect(summary.protectedPrincipalTotal).toBe(2_150_000);
    expect(summary.managerOwnPrincipal).toBe(350_000);
    expect(summary.totalContributorPrincipal).toBe(2_500_000);
    expect(summary.investorLiabilities).toHaveLength(4);

    // 校验当前运行阶段与历史累计严格分层：中泰第二阶段 843,001 为唯一在途主力风险策略，中信已转现金备用金，股票当期投入 = 0
    expect(summary.currentStage.items).toHaveLength(1);
    expect(summary.currentStage.items[0].productId).toBe('P-ZHONGTAI-INDEX');
    expect(summary.currentStage.totalInvested).toBeCloseTo(843001, 2);
    expect(summary.currentStage.totalValuation).toBeCloseTo(ztLatestVal, 2);
    expect(summary.currentStage.totalRetainedProfit).toBe(0);
    expect(summary.currentStage.legacyTailValue).toBe(40000);
    const emCheck = v2.products.find((p) => p.id === 'NEW-1776613390872')!;
    expect(computeProductAnalytics(emCheck, v2.profitRecords).currentPhaseInvested).toBe(0);

    // 校验 007 总览与 002 妈妈的换仓与转现金备用金份额守恒、零虚增未分配资金
    const masterInv = v2.investors.find((i) => i.id === '007')!;
    const masterA = computeInvestorAnalytics(
      masterInv,
      v2.products,
      v2.interestRecords,
      v2.profitRecords,
      v2.snapshotDate
    );
    expect(masterA.unallocatedCash).toBeCloseTo(0, 1);
    expect(masterA.closedPositions.find((p) => p.productId === 'NEW-1776613419305')?.realizedPnl).toBeCloseTo(-79000, 1);
    expect(masterA.closedPositions.find((p) => p.productId === 'NEW-1776613360355')?.marketValue).toBeCloseTo(0, 1);
    expect(masterA.activePositions.find((p) => p.productId === 'P-CASH-RESERVE')?.costBasis).toBeCloseTo(428864.58, 1);
    expect(masterA.activePositions.find((p) => p.productId === 'P-CASH-RESERVE')?.marketValue).toBeCloseTo(428864.58, 1);
    expect(masterA.activePositions.find((p) => p.productId === 'NEW-1776613390872')?.marketValue).toBeCloseTo(40000, 1);
    expect(masterA.activePositions.find((p) => p.productId === 'P-ZHONGTAI-INDEX')?.costBasis).toBeCloseTo(781000, 1);

    // 校验 002 妈妈：175 万 = 150 万中信期货（阶段三结清转入银行现金备用金 428,864.58）+ 12.5 万基金 + 12.5 万股票（转投 195,250 至中泰期货，东财留尾仓 10,000）
    const momInv = v2.investors.find((i) => i.id === '002')!;
    const momA = computeInvestorAnalytics(
      momInv,
      v2.products,
      v2.interestRecords,
      v2.profitRecords,
      v2.snapshotDate
    );
    expect(momA.unallocatedCash).toBeCloseTo(0, 1);
    expect(momA.closedPositions.find((p) => p.productId === 'NEW-1776613360355')?.marketValue).toBeCloseTo(0, 1);
    expect(momA.activePositions.find((p) => p.productId === 'P-CASH-RESERVE')?.costBasis).toBeCloseTo(428864.58, 1);
    expect(momA.activePositions.find((p) => p.productId === 'P-CASH-RESERVE')?.marketValue).toBeCloseTo(428864.58, 1);
    expect(momA.activePositions.find((p) => p.productId === 'P-ZHONGTAI-INDEX')?.costBasis).toBeCloseTo(195250, 1);
    expect(momA.activePositions.find((p) => p.productId === 'NEW-1776613390872')?.marketValue).toBeCloseTo(10000, 1);
    expect(momA.closedPositions.find((p) => p.productId === 'NEW-1776613419305')?.totalSubscribedCost).toBeCloseTo(125000, 1);
    expect(momA.closedPositions.find((p) => p.productId === 'NEW-1776613419305')?.totalRedeemedAmount).toBeCloseTo(105250, 1);

    // 校验 002 妈妈 2026-03-27 ¥55,958（INT-NEW-008）保留代持私募赎回收益转付留痕，但从已发利息、未付应计及平台利润瀑布中彻底剔除
    // 同时校验 2027-01-02 沟通纪要与利率统一下调至 3%（追溯全周期重算，多发部分形成预付抵扣）
    const passThroughRec = v2.interestRecords.find((r) => r.id === 'INT-NEW-008');
    expect(passThroughRec).toBeDefined();
    expect(passThroughRec?.amount).toBe(55958);
    expect(passThroughRec?.excludeFromInterest).toBe(true);
    expect(momInv.fixedRate).toBe(0.03);
    expect(momInv.rateUpdatedAt).toBe('2027-01-02');
    expect(momInv.notices.some((n) => n.id === 'NTC-RATE-ADJ-20270102-002')).toBe(true);
    expect(momA.interest.totalPaid).toBeCloseTo(129041.17, 2);
    expect(momA.interest.unpaidBalance).toBeCloseTo(momA.interest.totalAccrued - 129041.17, 2);
    expect(momA.interest.unpaidBalance).toBeLessThan(0);
    expect(summary.totalInterestPaid).toBeCloseTo(134235.3, 2);
    expect(summary.retainedSurplus).toBeCloseTo(381664 - 115000 - 134235.3, 2);

    // 校验 001 戚俊皓：35 万 = 17.5 万基金 + 17.5 万股票（不含中信期货，转投 273,350 至中泰期货）
    const selfA = computeInvestorAnalytics(
      v2.investors.find((i) => i.id === '001')!,
      v2.products,
      v2.interestRecords,
      v2.profitRecords,
      v2.snapshotDate
    );
    expect(selfA.unallocatedCash).toBeCloseTo(0, 1);
    expect(selfA.activePositions.find((p) => p.productId === 'NEW-1776613360355')).toBeUndefined();
    expect(selfA.activePositions.find((p) => p.productId === 'P-ZHONGTAI-INDEX')?.costBasis).toBeCloseTo(273350, 1);
    expect(selfA.activePositions.find((p) => p.productId === 'NEW-1776613390872')?.marketValue).toBeCloseTo(14000, 1);

    const dadInv = v2.investors.find((i) => i.id === '003')!;
    const dadA = computeInvestorAnalytics(
      dadInv,
      v2.products,
      v2.interestRecords,
      v2.profitRecords,
      v2.snapshotDate
    );
    expect(dadA.isPrincipalProtected).toBe(true);
    expect(dadA.protectedTotalEquity).toBeGreaterThan(200_000);
    const dadTimeline = buildFixedInterestTimeline(
      dadInv.fundFlow,
      dadInv.fixedRate,
      v2.interestRecords.filter((r) => r.investorId === dadInv.id),
      v2.snapshotDate,
      12
    );
    expect(dadTimeline.length).toBeGreaterThan(12);
    expect(dadTimeline.some((pt) => pt.isForecast)).toBe(true);

    const demoInv = v2.investors.find((i) => i.demo);
    expect(demoInv).toBeDefined();
    if (demoInv) {
      const demoStats = computeInvestorAnalytics(
        demoInv,
        v2.products,
        v2.interestRecords,
        v2.profitRecords,
        demoInv.lastReview
      );
      expect(demoStats.positions).toHaveLength(9);
      expect(demoStats.netInvested).toBe(900_000);
      expect(demoStats.totalMarketValue).toBeGreaterThan(900_000);
    }

    // 校验管理员与 001 戚俊皓保留原有登录名并新增别名「布偶7」
    expect(v2.adminUsers[0].username).toBe('戚俊皓');
    expect(v2.adminUsers[0].usernames).toContain('布偶7');
    const selfInv = v2.investors.find((i) => i.id === '001')!;
    expect(selfInv.usernames).toEqual(expect.arrayContaining(['布偶', '自己', 'AutumnPants', '布偶7']));

    // 校验管理后台全览与 5 位真实投资者视图均可无异常渲染（含换仓流转与保本固息图表组件）
    const t = createTranslator('zh');
    const adminHtml = renderToStaticMarkup(
      React.createElement(AdminOverview, { data: v2, theme: 'light', lang: 'zh', t })
    );
    expect(adminHtml).toContain('策略换仓与资金流转脉络');
    expect(adminHtml).toContain('资金来源与保本兑付结构');
    expect(adminHtml).toContain('银行账户 · 现金备用金');
    expect(adminHtml).toContain('现金备用 · 非风险仓位');
    expect(adminHtml).toContain('已清盘');
    expect(adminHtml).toContain('近乎封盘 · 尾仓');
    expect(adminHtml).toContain(ztLatestDdStr);
    // 校验在策略归档区中，东方财富股票位于招商银行基金下方
    const archiveStart = adminHtml.indexOf('已清盘 / 近乎封盘历史策略归档');
    expect(archiveStart).toBeGreaterThan(-1);
    const cmbIdx = adminHtml.indexOf('招商银行', archiveStart);
    const emIdx = adminHtml.indexOf('东方财富', archiveStart);
    expect(cmbIdx).toBeGreaterThan(archiveStart);
    expect(emIdx).toBeGreaterThan(cmbIdx);

    // 校验产品深度详情页（含中信期货三阶段合作条款、利润提取与管理人分成明细）可无异常渲染
    const detailHtml = renderToStaticMarkup(
      React.createElement(ProductDetailView, {
        products: v2.products,
        selectedProductId: 'NEW-1776613360355',
        profitRecords: v2.profitRecords,
        commissionRecords: v2.commissionRecords,
        benchmarks: v2.benchmarks,
        theme: 'dark',
        lang: 'zh',
        t,
      })
    );
    expect(detailHtml).toContain('策略产品深度详情');
    expect(detailHtml).toContain('43 万本金保本合作');
    expect(detailHtml).toContain('各运行阶段核心指标对比');
    expect(detailHtml).toContain('阶段利润结算与分成明细');

    // 校验中泰期货详情页默认以名义本金去杠杆口径呈现超额收益
    const ztDetailHtml = renderToStaticMarkup(
      React.createElement(ProductDetailView, {
        products: v2.products,
        selectedProductId: 'P-ZHONGTAI-INDEX',
        profitRecords: v2.profitRecords,
        commissionRecords: v2.commissionRecords,
        benchmarks: v2.benchmarks,
        theme: 'light',
        lang: 'zh',
        t,
      })
    );
    expect(ztDetailHtml).toContain('名义去杠杆');
    expect(ztDetailHtml).toContain('超额收益(名义)');
    expect(ztDetailHtml).toContain(ztLatestAlphaStr);
    expect(ztDetailHtml).not.toContain('>保证金<');

    for (const inv of v2.investors.filter((i) => !i.demo)) {
      const slice = buildInvestorSlice(v2, inv);
      for (const tab of ['overview', 'positions', 'interest', 'notices'] as const) {
        const html = renderToStaticMarkup(
          React.createElement(InvestorPortal, {
            slice,
            activeTab: tab,
            theme: 'dark',
            lang: 'zh',
            t,
          })
        );
        expect(html.length).toBeGreaterThan(200);
        if (tab === 'overview') {
          // 校验每位真实投资者总览页均包含「实际资金运作去向与当前留存全览」模块，且导出投资日报 PDF 按钮已正式启用
          expect(html).toContain('实际资金运作去向与当前留存全览');
          expect(html).toContain('实际总留存资产');
          expect(html).toContain('总账收口：');
          expect(html).toContain('导出投资日报 PDF');
          expect(html).not.toContain('开发中');
        }
        if (tab === 'overview' && inv.fixedRate != null) {
          expect(html).toContain('保本固息协议');
          expect(html).toContain('保本固息收益走势与利率水平');
          expect(html).toContain('累计利息进度');
          expect(html).not.toContain('保本本息总值');
          expect(html).toContain('底层资金投向与策略换仓披露');
          // 校验实际资金去向模块位于保本固息协议之后、底层资金投向与策略换仓披露之前
          const fiIdx = html.indexOf('保本固息收益走势与利率水平');
          const journeyIdx = html.indexOf('实际资金运作去向与当前留存全览');
          const discIdx = html.indexOf('底层资金投向与策略换仓披露');
          expect(journeyIdx).toBeGreaterThan(fiIdx);
          expect(discIdx).toBeGreaterThan(journeyIdx);
          if (inv.id === '002') {
            // 校验 002 妈妈中信阶段三结清转入银行现金备用金（427,214 -> 428,865 + 阶段三落袋 +60,000 = +61,651 / +14.43%）
            // 以及前序阶段 150 万 -> 42.72 万的中途净分红 +206,664 与全周期总回流 695,529
            expect(html).toContain('账户在途');
            expect(html).toContain('银行账户 · 现金备用金');
            expect(html).toContain('阶段三 · 43 万保本结清 → 转现金备用');
            expect(html).toContain('¥427,214');
            expect(html).toContain('¥428,865');
            expect(html).toContain('+¥60,000');
            expect(html).toContain('+¥61,651');
            expect(html).toContain('+14.43%');
            expect(html).toContain('中途分红');
            expect(html).toContain('+¥206,664');
            expect(html).toContain('-¥866,122');
            expect(html).toContain('¥695,529');
            expect(html).toContain('-¥804,471');
            expect(html).toContain('¥1,750,000');
            expect(html).toContain('¥266,664');
            // 校验单位净值对比已移除「组合整体净值」，保留全部 4 条独立风险策略曲线
            expect(html).not.toContain('组合整体净值');
            expect(html).toContain('中泰期货 · 宽基期货');
            expect(html).toContain('中信期货 · 大宗商品期货');
            expect(html).toContain('招商银行 · 基金 (已清盘)');
            expect(html).toContain('东方财富 · 股票 (近乎封盘 · 尾仓)');
          }
          if (inv.id === '003' || inv.id === '005') {
            expect(html).toContain('¥200,000');
            expect(html).toContain('第一阶段 · 基金与股票各投一半');
            expect(html).toContain('第二阶段 · 中泰期货宽基期货（当前）');
          }
        }
      }
    }

    // 校验商品综合基准去除 (10/10/80) 且带悬停成分浮层，并校验三语（简/繁/英）完整渲染与语言切换解除置灰
    expect(detailHtml).toContain('商品综合基准');
    expect(detailHtml).not.toContain('10/10/80');
    expect(detailHtml).toContain('kh-hover-tip');
    expect(detailHtml).toContain('10% 中证 1000 + 10% 沪金 + 80% 中证商品期货指数');

    const tHant = createTranslator('zh-hant');
    const tEn = createTranslator('en');
    const momSlice = buildInvestorSlice(v2, momInv);

    const hantDetail = renderToStaticMarkup(
      React.createElement(ProductDetailView, {
        products: v2.products,
        selectedProductId: 'NEW-1776613360355',
        profitRecords: v2.profitRecords,
        commissionRecords: v2.commissionRecords,
        benchmarks: v2.benchmarks,
        theme: 'light',
        lang: 'zh-hant',
        t: tHant,
      })
    );
    expect(hantDetail).toContain('商品綜合基準');
    expect(hantDetail).not.toContain('10/10/80');
    expect(hantDetail).toContain('10% 中證 1000 + 10% 滬金 + 80% 中證商品期貨指數');

    const enDetail = renderToStaticMarkup(
      React.createElement(ProductDetailView, {
        products: v2.products,
        selectedProductId: 'NEW-1776613360355',
        profitRecords: v2.profitRecords,
        commissionRecords: v2.commissionRecords,
        benchmarks: v2.benchmarks,
        theme: 'light',
        lang: 'en',
        t: tEn,
      })
    );
    expect(enDetail).toContain('Commodity Blend');
    expect(enDetail).not.toContain('10/10/80');
    expect(enDetail).toContain('10% CSI 1000 + 10% SHFE Gold + 80% CSI Commodity Futures Index');

    const enMomOverview = renderToStaticMarkup(
      React.createElement(InvestorPortal, {
        slice: momSlice,
        activeTab: 'overview',
        theme: 'light',
        lang: 'en',
        t: tEn,
      })
    );
    expect(enMomOverview).toContain('Capital Journey &amp; Current Retention Overview');
    expect(enMomOverview).toContain('Export Daily Report PDF');
    expect(enMomOverview).not.toContain('In Dev');
    expect(enMomOverview).not.toContain('账户在途');
    expect(enMomOverview).not.toContain('当期已落袋');
    expect(enMomOverview).not.toContain('中途分红');
    expect(enMomOverview).not.toContain('实际资金运作去向与当前留存全览');

    const hantMomOverview = renderToStaticMarkup(
      React.createElement(InvestorPortal, {
        slice: momSlice,
        activeTab: 'overview',
        theme: 'light',
        lang: 'zh-hant',
        t: tHant,
      })
    );
    expect(hantMomOverview).toContain('實際資金運作去向與當前留存全覽');
    expect(hantMomOverview).toContain('帳戶在途');
    expect(hantMomOverview).toContain('銀行帳戶 · 現金備用金');
    expect(hantMomOverview).toContain('匯出投資日報 PDF');
    expect(hantMomOverview).not.toContain('開發中');

    // 校验 002 妈妈利息流水页在三语下均保留 ¥55,958 代持转付留痕标注，且按 3% 重算后显示预付抵扣与沟通纪要
    const zhMomInterest = renderToStaticMarkup(
      React.createElement(InvestorPortal, {
        slice: momSlice,
        activeTab: 'interest',
        theme: 'light',
        lang: 'zh',
        t,
      })
    );
    expect(zhMomInterest).toContain('3.00%');
    expect(zhMomInterest).toContain('¥129,041.17');
    expect(zhMomInterest).not.toContain('¥184,999.17');
    expect(zhMomInterest).toContain('已预付抵扣');
    expect(zhMomInterest).toContain('代持转付 · 不计入利息');
    expect(zhMomInterest).toContain('¥55,958');

    const enMomInterest = renderToStaticMarkup(
      React.createElement(InvestorPortal, {
        slice: momSlice,
        activeTab: 'interest',
        theme: 'light',
        lang: 'en',
        t: tEn,
      })
    );
    expect(enMomInterest).toContain('3.00%');
    expect(enMomInterest).toContain('¥129,041.17');
    expect(enMomInterest).toContain('Prepaid Credit');
    expect(enMomInterest).toContain('Pass-Through · Excl. Interest');
    expect(enMomInterest).toContain('Nominee private-fund redemption gain transfer (excluded from interest)');

    const zhMomNotices = renderToStaticMarkup(
      React.createElement(InvestorPortal, {
        slice: momSlice,
        activeTab: 'notices',
        theme: 'light',
        lang: 'zh',
        t,
      })
    );
    expect(zhMomNotices).toContain('保本协议利率调整沟通纪要（统一调至年化 3%）');

    const enMomNotices = renderToStaticMarkup(
      React.createElement(InvestorPortal, {
        slice: momSlice,
        activeTab: 'notices',
        theme: 'light',
        lang: 'en',
        t: tEn,
      })
    );
    expect(enMomNotices).toContain('Principal-Protected Rate Adjustment Memo (Unified to 3% p.a.)');

    const momDailyModel = buildDailyReportModel(momSlice, { lang: 'zh' });
    expect(momDailyModel.paidInterest).toBeCloseTo(129041.17, 2);
    expect(momDailyModel.unpaidInterest).toBeLessThan(0);
    expect(momDailyModel.recentInterests.some((r) => r.amount === 55958)).toBe(false);
    const momDailyHtml = renderDailyReportHtml(momDailyModel);
    expect(momDailyHtml).toContain('已预付抵扣');
    expect(momDailyHtml).not.toContain('未付应计利息 -¥');

    const enLoginHtml = renderToStaticMarkup(
      React.createElement(LoginPage, {
        t: tEn,
        bootStatus: {
          hasVaultManifest: true,
          vaultManifest: null,
          hasLegacyPlaintext: false,
          hasDemoData: true,
          snapshotDate: '2026-12-25',
          platformName: 'KaiHao Capital',
        },
        loading: false,
        onLogin: async () => {},
        onEnterDemo: async () => {},
      })
    );
    expect(enLoginHtml).toContain('Try Sample Account (No Password)');
    expect(enLoginHtml).not.toContain('免密体验演示账户');

    const shellHtml = renderToStaticMarkup(
      React.createElement(
        Shell,
        {
          lang: 'en',
          onChangeLang: () => {},
          theme: 'light',
          onToggleTheme: () => {},
          t: tEn,
          session: null,
          onLogout: () => {},
          navItems: [],
          activeTab: 'overview',
          onSelectTab: () => {},
          snapshotDate: '2026-12-25',
        },
        React.createElement('div', null, 'ok')
      )
    );
    expect(shellHtml).not.toContain('is-wip');

    // 校验管理后台 5 个页面在英文模式下均无异常渲染且包含新增字段
    const noop = () => {};
    const adminInvEn = renderToStaticMarkup(
      React.createElement(AdminInvestors, { data: v2, onUpdateData: noop, onPreviewInvestor: noop, lang: 'en', t: tEn })
    );
    const adminProdEn = renderToStaticMarkup(
      React.createElement(AdminProducts, { data: v2, onUpdateData: noop, lang: 'en', t: tEn })
    );
    const adminValEn = renderToStaticMarkup(
      React.createElement(AdminValuation, { data: v2, onUpdateData: noop, lang: 'en', t: tEn })
    );
    const adminPayEn = renderToStaticMarkup(
      React.createElement(AdminPayouts, { data: v2, onUpdateData: noop, lang: 'en', t: tEn })
    );
    const adminVaultEn = renderToStaticMarkup(
      React.createElement(AdminVaultPublisher, { data: v2, onUpdateData: noop, hasUnsavedDraft: false, onDiscardDraft: noop, lang: 'en', t: tEn })
    );
    const adminOvEn = renderToStaticMarkup(
      React.createElement(AdminOverview, {
        data: v2,
        theme: 'light',
        lang: 'en',
        t: tEn,
        onOpenDailyReportSettings: noop,
      })
    );
    expect(adminInvEn).toContain('Master Overview');
    expect(adminInvEn).toContain('Add Investor');
    expect(adminInvEn).toContain('Daily Report Subscriptions');
    expect(adminInvEn).toContain('Export Config JSON');
    expect(adminProdEn).toContain('Stage Capital');
    expect(adminValEn).toContain('Batch Valuation');
    expect(adminPayEn).toContain('Fixed-Rate Accrued vs. Paid Reconciliation');
    expect(adminVaultEn).toContain('Static per-user encrypted publisher');
    expect(adminVaultEn).toContain('Daily Report Subscriptions');
    expect(adminOvEn).toContain('Current Operating Stage');
    expect(adminOvEn).toContain('Daily Push');
    expect(adminOvEn).toContain('Export Weekly Report PDF');
    expect(adminOvEn).not.toContain('当期主力投入');

    // 校验投资日报（固定保本 / 自营 / 总览 / 演示）与双页管理人投资周报渲染内核（含三语与无 NaN / 无破折号审计）
    const dailyModels = [];
    for (const inv of v2.investors) {
      const sl = buildInvestorSlice(v2, inv);
      for (const l of ['zh', 'zh-hant', 'en'] as const) {
        const model = buildDailyReportModel(sl, { lang: l });
        const html = renderDailyReportHtml(model);
        expect(html).toContain('<!DOCTYPE html>');
        expect(html).not.toContain('NaN');
        expect(html).not.toContain('10/10/80');
        expect(html).not.toContain('——');
        if (l === 'zh') {
          expect(html).toContain('投资日报');
          if (!inv.demo) dailyModels.push(model);
        } else if (l === 'zh-hant') {
          expect(html).toContain('投資日報');
        } else {
          expect(html).toContain('DAILY BRIEFING');
        }
      }
    }

    const weeklyZh = buildWeeklyReportModel(v2, {
      lang: 'zh',
      adminNote: '下周重点跟踪中泰宽基持仓波动。',
    });
    const weeklyHtml = renderWeeklyReportHtml(weeklyZh);
    expect(weeklyHtml).toContain('管理人投资周报');
    expect(weeklyHtml).toContain('page-break');
    expect(weeklyHtml).toContain('下周重点跟踪中泰宽基持仓波动。');
    expect(weeklyHtml).not.toContain('NaN');
    expect(weeklyHtml).not.toContain('——');

    const weeklyNoNoteHtml = renderWeeklyReportHtml(buildWeeklyReportModel(v2, { lang: 'en' }));
    expect(weeklyNoNoteHtml).toContain('WEEKLY MANAGER REPORT');
    expect(weeklyNoNoteHtml).not.toContain('Manager Notes &amp; Outlook');

    const digest = buildWechatDailyDigestText(dailyModels, weeklyZh);
    expect(digest).toContain('恺皓资本投资日报');
    expect(digest).toContain('管理人投资周报');
    expect(digest).not.toContain('——');
  });

  it('discards stale localStorage admin drafts when remote vault manifest has updated', () => {
    if (!fs.existsSync(localBackupPath)) return;
    const raw = JSON.parse(fs.readFileSync(localBackupPath, 'utf-8')) as Record<string, unknown>;
    const v2 = upgradeLegacyToV2(raw);

    const store = new Map<string, string>();
    const prevLS = (globalThis as { localStorage?: Storage }).localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear(),
        key: (i: number) => Array.from(store.keys())[i] ?? null,
        get length() {
          return store.size;
        },
      },
    });

    try {
      const staleDraft = {
        ...v2,
        products: v2.products.filter((p) => p.id !== 'P-CASH-RESERVE'),
      };
      // 1) 旧版无 baseRemoteUpdatedAt 的草稿应被自动清理，不覆盖远端新密文库
      store.set(ADMIN_DRAFT_KEY, JSON.stringify({ savedAt: Date.now() + 60_000, data: staleDraft }));
      const resolved1 = mergeAdminDraftIfNewer(v2, '2026-12-30T06:34:16.253Z');
      expect(resolved1.products.some((p) => p.id === 'P-CASH-RESERVE')).toBe(true);
      expect(store.has(ADMIN_DRAFT_KEY)).toBe(false);

      // 2) 基于旧版 manifest updatedAt 生成的草稿，在远端更新后也应自动失效
      saveAdminDraft(staleDraft, '2026-12-30T05:00:00.000Z');
      const resolved2 = mergeAdminDraftIfNewer(v2, '2026-12-30T06:34:16.253Z');
      expect(resolved2.products.some((p) => p.id === 'P-CASH-RESERVE')).toBe(true);
      expect(store.has(ADMIN_DRAFT_KEY)).toBe(false);

      // 3) 基于当前远端同一基线且修改晚于远端时间的草稿应保留
      const activeEdit = { ...v2, platformName: '恺皓资本草稿编辑' };
      saveAdminDraft(activeEdit, '2026-12-30T06:34:16.253Z');
      const resolved3 = mergeAdminDraftIfNewer(v2, '2026-12-30T06:34:16.253Z');
      expect(resolved3.platformName).toBe('恺皓资本草稿编辑');
      expect(store.has(ADMIN_DRAFT_KEY)).toBe(true);
    } finally {
      if (prevLS === undefined) {
        delete (globalThis as { localStorage?: Storage }).localStorage;
      } else {
        Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prevLS });
      }
    }
  });
});
