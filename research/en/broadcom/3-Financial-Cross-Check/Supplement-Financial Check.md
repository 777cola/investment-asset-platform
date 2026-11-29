# Broadcom（AVGO）— Financial Check Supplement

- Research date：2026/10/02
- Price：355.14 USD
- Market cap：Roughly USD 1.69 trillion (based on 4.77 billion shares)

## Notes

Verification: each metric is cross-checked against at least two independent sources, and any deviation above 1% is explained by source differences. Seven of the eight items in the table show deviations of ≤0.1pct; the sole 0.66% reflects a definitional difference between "guidance vs consensus" and is not treated as a data error. Three items are derived: software revenue (total revenue less semiconductors), FY25Q3 segment (back-solved from YoY growth) and FY25Q4 AI revenue (back-solved from +236%). Media sources: Yicai 2026/09/03, Stockstar 2026/09/02, Sinolink Securities 2026/09/04; consensus from LSEG.

## Dual-source cross-check (FY26Q3, unit: USD million)

| Metric | Source A (company disclosure) | Source B (media/broker) | Deviation | Processing |
|---|---|---|---|---|
| Total revenue | 29,591 (company financial report) | 29,591 (Yicai citing financial report, USD 29.59 billion) | 0% | Adopt |
| Semiconductor solutions | 20,840 (reportable segment) | 20,840 (Stockstar, USD 20.84 billion) | 0% | Adopt |
| AI semiconductors among them | 16,700 (call basis) | 16,700 (written as 16.7 billion in the media) | <0.1% | Adopt |
| Infrastructure software | 8,751 (total revenue − semiconductor, estimated) | 8,750 (media, 8.75 billion) | 0.01% | Use estimated values and label them |
| Non-GAAP gross margin | 75.0% (financial report) | 74.9% (rounded by some media) | 0.1pct | Adopt financial reports |
| Non-GAAP net profit | 16,372 (financial report) | 16,370 (media, USD 16.37 billion) | 0.01% | Adopt financial reporting |
| Fixed-rate debt | 59,600 (financial statement notes) | USD 59.6 billion (as reported) | 0% | Adopt |
| FY26Q4 revenue | 34,800 (company guidance) | 35,030 (LSEG consensus) | 0.66% | Do not consolidate; report the two bases separately |

> Source A: Broadcom FY26Q3 results and earnings call (2026/09/02). Source B: Yicai (2026/09/03), Stockstar (2026/09/02), Sinolink Securities (2026/09/04). Deviation = |A − B| / A.

## Only one item deviates by more than 1%, and it is not a deviation

Q4 revenue guidance of USD 34.8 billion came in 0.66% below the USD 35.03 billion consensus. Strictly speaking that sits inside the 1% threshold, but it is the only "difference" in this report that carries information, so we address it separately.

Guidance and consensus are not the same thing: guidance is what the company says, consensus is what analysts guess. Guidance 1% below consensus means the sell-side models were more optimistic than the company itself.The market's reaction to this report was not "weak results" but "the company did not deliver an above-consensus next quarter." The stock fell after the close on September 2 and closed at USD 357.16 on September 3, down 2.7%, on exactly this logic.

One clarification: AI revenue of USD 16.7 billion appears in several media versions (16.68 billion, 16.7 billion, 16.72 billion), with the differences coming from rounding to USD 0.1 billion. This report uses USD 16,700 million throughout.

## Three figures that must be flagged as estimates

First, infrastructure software at 8,751. Broadcom discloses only total revenue and the semiconductor segment, so software is derived by subtraction. Cross-check: 8,751 versus 6,728 a year ago, growth of 30.1%, in line with consensus expectations for VMware's subscription transition, and the order of magnitude holds.

Second, the FY25Q3 segment data. Semiconductor at 9,181 is back-solved from +127% and AI at 5,202 from +221%; the two sum to 14,383, and the derived non-AI semiconductor figure of 3,979 squares with the common-sense view of low single-digit growth in the legacy business (4,140 this year, +4.05% YoY).

Third, FY26Q4 AI guidance of 21,700, up +236% YoY, implies AI revenue of 6,458 a year ago, self-consistent with a full-year FY25 AI scale of around USD 20 billion. The three back-solved values interlock, indicating no internal contradiction in this set of numbers.

## The finally adopted methodology

All margins and EPS in this report are on a Non-GAAP basis; net assets and tax burden are on a GAAP basis. Segment revenue uses company-disclosed figures; software revenue is an estimate and is flagged as such. Market cap is USD 355.14 × 4.77 billion shares; the P/E denominator is the FY27 consensus EPS of USD 19.38.

Avoiding the media convention is a practical choice: media often label Non-GAAP net income as "net income" and conflate the USD 16.372 billion figure with the GAAP figure of USD 13.1 billion, turning a 44% net margin into 55%. The same filing yields two net margins; the only difference is whether amortisation and stock-based compensation are excluded. This report gives both and labels the basis.

One final discipline: no information after the report date is used. All figures are as of the September 2, 2026 filing; the share price is as of the October 2 close.

## Beyond the reconciliation: three metrics with only a single source

Cross-validation demands confirmation from at least two independent sources. Three key figures in this report fail that test:

First, the USD 37 billion financing platform rests on a Bank of America estimate alone; the company has neither confirmed nor denied it. Second, XPU at 73% of AI revenue comes from a single source — the earnings call — with no segment disclosure against which to check it. Third, customer deployment scale (Anthropic 5GW in 2027, OpenAI 1.3GW, Meta 3GW cumulative by 2028) is entirely the company relaying customer plans; the customers have not publicly confirmed them.

These three figures happen to carry the greatest weight in the valuation. There is only one way to handle them: treat them as "management claims", not "verified data", and give them wider error bands in the scenario assumptions — which is why the bear case assigns AI revenue of just USD 85 billion, 26% below company guidance.

## Sources

- Broadcom FY2026 Q3 Results and Conference Call (2026/09/02)
- Yicai: Broadcom guides AI revenue to double for a second straight fiscal year, yet the stock closed lower (2026/09/03)
- Sinolink Securities reiterates Buy on Broadcom (2026/09/04)
- Understanding the AI Era: "Broadcom's AI Chip Orders Surge, So Why Does the Stock Keep Falling" (2026/09/16)
- Securities Star, "Revenue Surges 86%, AI Revenue Up 221% — So Why Did Broadcom Still Plunge After Hours" (2026/09/02)
- Share price vs. 52-week range: batchdata daily data (as of the October 2, 2026 close)
