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
import { upgradeLegacyToV2 } from './schema';
import { buildInvestorSlice } from './vault';
import { createTranslator } from '../i18n/dict';
import { AdminOverview } from '../pages/admin/AdminOverview';
import { InvestorPortal } from '../pages/investor/InvestorPortal';
import { ProductDetailView } from '../components/ProductDetailView';

describe('Real latest.json v1 -> v2 migration & futures Excel sync audit', () => {
  const legacyPath = path.resolve(__dirname, '../../../data/latest.json');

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

    // 校验中信期货大宗商品已合并至原 NEW-1776613360355 且无重复产品，三阶段复权净值均与 Excel 精确一致
    expect(v2.products.find((p) => p.id === 'P-CITIC-COMMODITY')).toBeUndefined();
    const citic = v2.products.find((p) => p.id === 'NEW-1776613360355');
    expect(citic).toBeDefined();
    if (citic) {
      expect(citic.phases).toHaveLength(3);
      const ca = computeProductAnalytics(citic, v2.profitRecords);
      // 含操盘手保本补款 +30,000（398,864.58 -> 428,864.58）
      expect(ca.latestValue).toBeCloseTo(428864.58, 2);

      // 阶段一：2026-03-10 -> 2026-03-27 = 1.3779
      const p1Start = ca.navSeries.find((pt) => pt.date === '2026-03-10')!;
      const p1End = ca.navSeries.find((pt) => pt.date === '2026-03-27')!;
      expect(p1End.unitNav / p1Start.unitNav).toBeCloseTo(1.3779, 3);

      // 阶段二：2026-03-30 -> 2026-10-28 = 0.2970
      const p2Start = ca.navSeries.find((pt) => pt.date === '2026-03-30')!;
      const p2End = ca.navSeries.find((pt) => pt.date === '2026-10-28')!;
      expect(p2End.unitNav / p2Start.unitNav).toBeCloseTo(0.297, 3);

      // 阶段三：12/14 停运点 1.0010，12/25 计入保本补款 +30,000 后净值 1.0763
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

      // 校验中信期货当前阶段（阶段三）最大回撤为 -30.73%，而非全周期 -76.48%
      expect(ca.currentPhase?.id).toBe('phase3');
      expect(ca.currentPhaseMaxDrawdown).toBeCloseTo(0.3073, 3);
      expect(ca.displayMaxDrawdown).toBeCloseTo(0.3073, 3);

      expect(v2.benchmarks.citicComposite.length).toBe(189);
    }

    // 校验中泰期货宽基第二阶段复权单位净值与 Excel 指数对比完全一致（0.3406）
    const zt = v2.products.find((p) => p.id === 'P-ZHONGTAI-INDEX');
    expect(zt).toBeDefined();
    if (zt) {
      const za = computeProductAnalytics(zt, v2.profitRecords);
      expect(za.netInvested).toBeCloseTo(843001, 2);
      expect(za.latestValue).toBeCloseTo(520808.04, 2);
      const p2Start = za.navSeries.find((pt) => pt.date === '2026-09-18');
      const p2End = za.navSeries.at(-1);
      expect(p2Start).toBeDefined();
      expect(p2End).toBeDefined();
      if (p2Start && p2End) {
        expect(p2End.unitNav / p2Start.unitNav).toBeCloseTo(0.3406, 3);
      }
      expect(v2.benchmarks.zhongtaiComposite.length).toBe(65);
      // 校验中泰期货去杠杆名义本金净值序列与名义超额 Alpha（0.9176 vs 基准 0.7883 -> +12.92%）
      expect(zt.notionalNavHistory?.length).toBe(65);
      const lastNotional = zt.notionalNavHistory!.at(-1)!.value;
      const lastZtBench = v2.benchmarks.zhongtaiComposite.at(-1)!.value;
      expect(lastNotional).toBeCloseTo(0.917553, 4);
      expect(lastNotional - lastZtBench).toBeCloseTo(0.1292, 3);
      // 校验中泰期货当前阶段（第二阶段）最大回撤按名义去杠杆口径为 -20.25%，而非保证金全周期 -79.88%
      expect(za.currentPhase?.id).toBe('phase2');
      expect(za.currentPhaseDrawdownIsNotional).toBe(true);
      expect(za.currentPhaseMaxDrawdown).toBeCloseTo(0.2025, 3);
      expect(za.displayMaxDrawdown).toBeCloseTo(0.2025, 3);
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

    // 校验已移除旧版 100 万现金占位项，总管理资产等于在途实盘策略市值（含中信补款 3 万）
    expect(v2.products.find((p) => p.id === 'NEW-1776708153737')).toBeUndefined();
    expect(summary.cashReserveValue).toBe(0);
    expect(summary.totalAum).toBeCloseTo(summary.totalRiskValue, 2);
    expect(summary.totalAum).toBeCloseTo(520808.04 + 40000 + 428864.58, 2);
    expect(summary.totalExtractedProfit).toBe(381664);
    expect(summary.totalCommissionPaid).toBe(115000);

    // 校验平台总览不重复计算已清盘基金、正确汇总 4 位资金出资人与保本负债
    expect(summary.closedProductCount).toBe(1);
    expect(summary.closedRealizedPnl).toBe(-79000);
    expect(summary.protectedPrincipalTotal).toBe(2_150_000);
    expect(summary.managerOwnPrincipal).toBe(350_000);
    expect(summary.totalContributorPrincipal).toBe(2_500_000);
    expect(summary.investorLiabilities).toHaveLength(4);

    // 校验当前运行阶段与历史累计严格分层：中信阶段三 427,213.98 + 中泰第二阶段 843,001 = 1,270,214.98；股票当期投入 = 0
    expect(summary.currentStage.items).toHaveLength(2);
    expect(summary.currentStage.totalInvested).toBeCloseTo(427213.98 + 843001, 2);
    expect(summary.currentStage.totalValuation).toBeCloseTo(428864.58 + 520808.04, 2);
    expect(summary.currentStage.totalRetainedProfit).toBe(60000);
    expect(summary.currentStage.legacyTailValue).toBe(40000);
    const emCheck = v2.products.find((p) => p.id === 'NEW-1776613390872')!;
    expect(computeProductAnalytics(emCheck, v2.profitRecords).currentPhaseInvested).toBe(0);

    // 校验 007 总览与 003 爸爸（保本 5%）的换仓份额守恒、零虚增未分配资金、以及固息时间轴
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
    expect(masterA.activePositions.find((p) => p.productId === 'NEW-1776613390872')?.marketValue).toBeCloseTo(40000, 1);
    expect(masterA.activePositions.find((p) => p.productId === 'P-ZHONGTAI-INDEX')?.costBasis).toBeCloseTo(781000, 1);
    expect(masterA.activePositions.find((p) => p.productId === 'NEW-1776613360355')?.costBasis).toBeCloseTo(427213.98, 1);
    expect(masterA.activePositions.find((p) => p.productId === 'NEW-1776613360355')?.marketValue).toBeCloseTo(428864.58, 1);

    // 校验 002 妈妈：175 万 = 150 万中信期货（全额阶段三 427,213.98 成本 / 428,864.58 估值）+ 12.5 万基金 + 12.5 万股票（转投 195,250 至中泰期货，东财留尾仓 10,000）
    const momInv = v2.investors.find((i) => i.id === '002')!;
    const momA = computeInvestorAnalytics(
      momInv,
      v2.products,
      v2.interestRecords,
      v2.profitRecords,
      v2.snapshotDate
    );
    expect(momA.unallocatedCash).toBeCloseTo(0, 1);
    expect(momA.activePositions.find((p) => p.productId === 'NEW-1776613360355')?.costBasis).toBeCloseTo(427213.98, 1);
    expect(momA.activePositions.find((p) => p.productId === 'NEW-1776613360355')?.marketValue).toBeCloseTo(428864.58, 1);
    expect(momA.activePositions.find((p) => p.productId === 'P-ZHONGTAI-INDEX')?.costBasis).toBeCloseTo(195250, 1);
    expect(momA.activePositions.find((p) => p.productId === 'NEW-1776613390872')?.marketValue).toBeCloseTo(10000, 1);
    expect(momA.closedPositions.find((p) => p.productId === 'NEW-1776613419305')?.totalSubscribedCost).toBeCloseTo(125000, 1);
    expect(momA.closedPositions.find((p) => p.productId === 'NEW-1776613419305')?.totalRedeemedAmount).toBeCloseTo(105250, 1);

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
    expect(adminHtml).toContain('已清盘');
    expect(adminHtml).toContain('近乎封盘 · 尾仓');
    expect(adminHtml).toContain('-20.25%');
    expect(adminHtml).toContain('-30.73%');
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
    expect(ztDetailHtml).toContain('+12.92%');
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
          // 校验每位真实投资者总览页均包含「实际资金运作去向与当前留存全览」模块，且打印按钮标注为开发中
          expect(html).toContain('实际资金运作去向与当前留存全览');
          expect(html).toContain('实际总留存资产');
          expect(html).toContain('总账收口：');
          expect(html).toContain('开发中');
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
            // 校验 002 妈妈中信阶段三双分支展示（上分支：成本 427,214 -> 估值 428,865；下分支：当期落袋 +60,000；淡色加总 488,865 / +61,651 / +14.43%）
            // 以及前序阶段 150 万 -> 42.72 万的中途净分红 +206,664 与全周期总回流 695,529
            expect(html).toContain('账户在途');
            expect(html).toContain('当期已落袋');
            expect(html).toContain('¥427,214');
            expect(html).toContain('¥428,865');
            expect(html).toContain('+¥60,000');
            expect(html).toContain('¥488,865');
            expect(html).toContain('+¥61,651');
            expect(html).toContain('+14.43%');
            expect(html).toContain('中途分红');
            expect(html).toContain('+¥206,664');
            expect(html).toContain('-¥866,122');
            expect(html).toContain('¥695,529');
            expect(html).toContain('-¥804,471');
            expect(html).toContain('¥1,750,000');
            expect(html).toContain('¥266,664');
            // 校验单位净值对比已移除「组合整体净值」，保留全部 4 条独立产品曲线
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
  });
});
