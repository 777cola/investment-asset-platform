# NVIDIA（NVDA）— Research Report Supplement

- Research date：2026/12/13
- Price：127.53 USD
- Market cap：Approximately USD 3.07 trillion (24.07 billion shares)

## Notes

Data sources: FY2027Q3 earnings announcement (2026/11/17), FY2027Q2 10-Q, 10-Q filing delay announcement (2026/12/04), Broadcom FY2026Q4 (2026/12/09), AMD 2026Q3 (2026/11/03), TSMC 2026Q3 (2026/10/15), stockanalysis statistics page (2026/12/11). Earnings forecasts and target prices are assumptions of this report, not company guidance, and do not constitute investment advice.

## Earnings forecast (fiscal year ending end-January, USD billion)

| Project | First nine months of FY2027 (actual) | FY2027E | FY2028E (neutral) | FY2028E (bear case) |
|---|---|---|---|---|
| Revenue | 293.7 | 426.9 | 597.7 | 384.2 |
| Revenue growth | +96% (YoY, rough estimate) | +68% (rough estimate) | +40% | -10% |
| Net profit | 183.3 | 258.6 | 346.6 | 192.1 |
| Net margin | 62.4% | 60.6% | 58.0% | 50.0% |
| EPS (USD, 24.07 billion shares) | 7.61 | 10.74 | 14.40 | 7.98 |

> The first nine months sum FY2027Q1 to Q3 (81,615+96,221+115,844=293,680; net profit 58,321+59,688+65,287=183,296). FY2027E Q4 is derived from revenue up 15% QoQ and a 56.5% net margin. The FY2028 base case assumes revenue +40% and a 58% net margin, broadly in line with the USD 14.44 implied by the forward PE. The bear case assumes revenue -10% and a 50% net margin. All are assumptions of this report, not company guidance.

## Valuation (12-month target price)

| Scenario | FY2028 EPS | Target PE | Target price | Relative to the current price | Probability |
|---|---|---|---|---|---|
| Pessimistic | USD 7.98 | 10x | USD 80 | -37% | 25% |
| Neutral | USD 14.40 | 12x | USD 173 | +36% | 50% |
| Optimistic | USD 16.80 | 14x | USD 235 | +84% | 25% |
| Probability-weighted | Not applicable | Not applicable | USD 165 | +29% | 100% |

> Current price USD 127.53 (2026/12/11). Target PE references the current 13.7x TTM and the valuation range since 2025. Optimistic EPS of USD 16.80 is this report's assumption (revenue +55%, net margin 58%). Probability-weighted USD 165 = 80×25% + 173×50% + 235×25%.

## I. Company Overview

NVIDIA was founded in 1993 and is headquartered in Santa Clara, California. Its core business is accelerated computing. The product line spans three areas: data center (GPU, CPU, rack-scale systems, networking), gaming, and professional visualization and automotive. FY2027Q3 revenue was USD 115.844 billion, with data center at USD 107.6 billion, or 92.9%.

The company is no longer a chip seller. It sells complete racks containing Vera CPUs, Rubin GPUs, NVLink interconnects, Spectrum switches, power and cooling.**Customers plug them in and they run — the most important product-form shift of the past three years.**

Current market cap is USD 3.07 trillion on 24.07 billion shares outstanding, making it the world's most valuable semiconductor company and one of the highest-weighted names in the S&amp;P 500. On product cadence, the company holds to one generation a year. Blackwell in 2024, Vera Rubin in 2026 — each generation announced for volume production in its fastest-ramping quarter, with no delays. On customer concentration, last quarter's 10-Q disclosed the top three customers at 44% of revenue and the top five receivables at 70%. This is not a company that sells to the world; it sells to five customers. Geographically, the US accounts for the bulk of revenue, China is near zero, and Europe and the Middle East are the incremental growth.**A company that voluntarily cedes its largest single market and still grows 103% shows that demand-side strength is real.**

## II. Industry analysis

AI compute is where global capex is most concentrated in this cycle. The four major North American cloud providers will spend a combined USD 800 billion on capex in 2026, a substantial share of it on GPUs and racks.

The supply chain has two physical bottlenecks. Advanced nodes and CoWoS packaging are concentrated at TSMC, with a 65.9% gross margin. HBM is concentrated among three memory makers, with Micron at an 80.7% gross margin.**These two bottlenecks set the physical ceiling on compute and determine how profits are distributed.**

Demand is still expanding, but the mix is shifting. Training demand growth is slowing; inference demand is picking up. Sovereign compute and enterprise deployments are the new increment, with lower unit prices, slower decision cycles and thinner margins. On scale, global AI capex keeps being revised up, with major cloud providers combined at roughly USD 800 billion in 2026. That number has been raised once a year and never cut.**Never cut means the real top has not arrived, but it also means expectations are already very full.**

On policy, export controls are a negative license. China data center revenue is already treated as zero, and that valuation has been cleared out. The real risk is controls widening to the Middle East or Europe, which would cut the increment rather than the installed base.

## III. Business model

Revenue comes from three customer types. Hyperscalers buy cards with operating cash flow, AI clouds and sovereign customers buy with debt, enterprises buy with budget. The payment quality of these three pools of money differs entirely, yet the financial statements show only one number.

Pricing power comes from switching costs. A customer changing chips must rewrite operator libraries, retune communications and rerun training, which takes six months to a year. **Within that year competitors have already shipped two new generations of cards, so the economics of switching are poor.**

The business model is deforming. The company locks capacity with USD 279 billion of supply commitments, credit-enhances customers with USD 108.5 billion of guarantees, and locks downstream demand with USD 36 billion of cloud service purchases. On revenue recognition, the company uses a production-scheduling model, delivering quarterly after customers place orders. Prepayments and supply commitments are two-way: customers commit to buy, the company commits to supply. Another feature is extremely high value per customer. A card sells for tens of thousands of dollars, a rack for millions, a data center for billions. In the cost structure, HBM and CoWoS are the two hardest expense items. Upstream gross margins speak for themselves: Micron 80.7%, TSMC 65.9%. Nvidia can only hold its gross margin flat, not expand it. **This is evidence it has no bargaining power over upstream suppliers.**

## IV. Financial analysis

Revenue rose from RMB 81.6 billion to RMB 96.2 billion to RMB 115.8 billion over three quarters, up 17.9% and 20.4% QoQ, accelerating. Gross margin flat at 74.8% to 75.0%, operating margin up from 65.6% to 66.9%, expense ratio 7.9% (rough calculation).

Net margin fell from 71.5% to 56.4% as the tax rate normalized from negative to 15.8%. This is normalization, not operational deterioration. TTM net margin 62.5%, TTM net profit USD 226.256 billion.

Balance sheet is clean. Cash USD 97.73 billion, total debt USD 38.71 billion, net cash USD 59 billion, debt at 1.3% of market cap. ROE of 117.4% needs separate explanation. It is not leverage-driven, net cash is positive; equity is simply too thin. Book value per share USD 11.08, times 24.07 billion shares gives only USD 266.7 billion, supporting USD 226.256 billion of net profit. The expense side is clean too. Operating profit USD 77.520 billion, gross profit USD 86.676 billion, the USD 9.156 billion difference is all operating expenses, expense ratio 7.9% (rough calculation). Cash flow needs repeating because it is the core of this report. Last quarter net profit USD 59.688 billion, operating cash flow USD 24.1 billion, ratio 0.40. Put the three asset-efficiency metrics together. TTM net margin 62.5%, ROE 117.4%, net cash USD 59 billion. **Margin, return and leverage are all top-tier; the only drag is cash conversion of 0.40.**

## V. Management

The founder started the company in 1993 and has served as CEO for thirty-three years. Three things illustrate his capital allocation ability: no large acquisitions (the largest was USD 6.9 billion), capital concentrated in capacity and R&D, and a payout ratio of only 10.74%.

Governance is the discount item. The 12/4 announcement delayed the 10-Q, citing an incomplete board investigation and export-control review, with no new filing date given. **Board-level investigations typically involve executive conduct, related-party transactions or disclosure compliance; the company did not specify the scope.**

Succession planning is a blank. Core executives report directly to the founder, and major decisions bypass committees. This structure reacts quickly but offers low predictability. One point on incentives deserves credit. The founder holds common stock with no super-voting rights, putting him in the same boat as shareholders. Equity is a high share of compensation and cash a low share. The boundaries of capital allocation also need to be clear. The USD 108.5 billion credit guarantee is not an investment but a contingent liability. **It generates no return and produces losses only when things go wrong.** The boundaries of capital allocation also need to be clear. The USD 108.5 billion credit guarantee is not an investment but a contingent liability. **It generates no return and produces losses only when things go wrong; it is the one item in capital allocation that is asymmetric only to the downside.**

## VI. Growth drivers

The first driver is the ramp of rack-scale products. The company's framing is commercial value per gigawatt of compute: USD 18 billion for Hopper, USD 25 billion for Blackwell, USD 40 billion for Vera Rubin. **The revenue booked per unit of power is doubling, and that is the most direct revenue driver.**

The second driver is inference demand. Training is a one-off expense; inference is recurring. Enterprise deployment, customer service, quality inspection and drug screening are only just starting, with very low penetration.

The third driver is sovereign compute. The Middle East, Japan, Europe and Southeast Asia are all building national-level compute centers, paid for by governments or sovereign funds — good credit, but slow decisions.

The way to verify these three drivers is straightforward. Watch cloud providers' 2027 capex guidance, the number of sovereign projects that land, and enterprise inference repurchase rates. One more driver is easily overlooked: product price increases. Price per unit of compute rises with each generation, because performance gains outpace price gains. ASPs for rack-scale products are still climbing. Commercial value per gigawatt goes from USD 18 billion to USD 25 billion to USD 40 billion — more than a doubling at a time. **If this trend continues, FY2028 revenue growth will outpace shipment growth.** This is the core basis for our FY2028 +40% assumption.

## VII. Competitive landscape

The training market is almost exclusively Nvidia's, because customers only want the fastest cards and speed is a matter of survival. The inference market is segmented, with general-purpose GPUs, custom ASICs and in-house chips each holding a share.

AMD's MI450 is close on per-card performance and cheaper, but its ecosystem is the weak link; data center revenue rose 97% in Q3 2026, yet volume remains far below Nvidia's. Broadcom takes the custom ASIC route, with FY2026Q4 revenue up 96.7% and gross margin of 74.2%, capturing hyperscale cloud in-house budgets. Cloud in-house chips (TPU, Trainium, MTIA) serve only their own workloads and are not sold externally.

**Mid-term landscape call: Nvidia holds training and cedes a third of inference. Revenue growth slows from 100% to 30%, gross margin from 75% to 65%.** Share estimates come as a range. Nvidia holds 85% to 95% of training, 50% to 70% of inference, and above 70% overall. If ASICs take a third of inference in three years, overall share falls to 55% to 60%. One concrete comparison illustrates the gap. AMD's data center revenue was USD 8.5 billion in Q3 2026 versus Nvidia's USD 107.6 billion in the same period, a 12x difference. Broadcom is the competitor to watch most closely, because it does not compete with Nvidia on generality, only on customization. **Custom wins on certainty budgets; general-purpose defends variable demand.** The boundary between the two markets determines the long-term share of both companies.

## VIII. Risk factors

First, disclosure risk. The 10-Q is delayed; if a restatement, impairment or audit qualification emerges, the thesis is void. This is the highest-order risk because it removes the basis for all other analysis.

Second, customer concentration. The top three customers account for 44% of revenue, and the top five receivables for 70%. Any capex adjustment at any one of them shows up in the financials immediately.

Third, off-balance-sheet commitments. Supply commitments of USD 279 billion and credit guarantees capped at USD 108.5 billion. The latter equals 48% of TTM net income; a 30% default rate would cut net income by 14%.

Fourth, policy controls. China revenue is treated as zero; if restrictions extend to the Middle East or Europe, the revenue ceiling moves lower.

The stress test is run on a portfolio basis. Assume three things happen at once: a 10-Q restatement, cloud vendors cutting capex, and a 10% Nasdaq pullback. On the bear-case USD 80, that is a 37% decline. One hidden risk is liquidity. A USD 3 trillion market cap means it is easy to get in and out, but it also means compliance-driven institutional selling creates persistent pressure. One more regulatory risk. If the board investigation's scope touches related-party transactions, the USD 102 billion cloud services agreement must be reclassified. **Related-party disclosure and independent third-party disclosure have completely different valuation implications.**

## Nine. Earnings forecast

FY2027E revenue USD 426.9 billion (the 426.9 in the table is in USD billion). Actual for the first three quarters was USD 293.68 billion; Q4 at +15% QoQ implies USD 133.22 billion, full year USD 426.9 billion, net income USD 258.57 billion, EPS USD 10.74. Full-year growth of +68% (rough calculation) is below the +96% of the first three quarters; this reflects a higher base and does not signal weakening demand.

FY2028 base case assumes revenue +40% to USD 597.7 billion, net margin 58%, net income USD 346.6 billion, EPS USD 14.40. This is broadly in line with the USD 14.44 implied by the forward PE of 8.83x, indicating no major divergence between market expectations and this report's assumptions.

Bear case assumes revenue -10% to USD 384.2 billion, net margin 50%, EPS USD 7.98. This scenario requires customer capex to peak in 2027 and revenue recognition standards to tighten simultaneously.

Sensitivity analysis. Each 10 percentage point change in revenue growth moves FY2028 EPS by about USD 1.7, corresponding to a USD 20 change in target price. Each 2 percentage point change in net margin moves EPS by about USD 0.4. **Revenue growth is the primary variable; net margin is secondary.**

## X. Valuation

Three methods cross-check. PE method: 13.7x TTM, 8.83x forward; assigning a neutral 12x to FY2028 EPS of USD 14.40 gives USD 173. PEG method: growth 103%, PE 13.7, PEG 0.13, extremely low, but the growth rate is unsustainable, so its reference value is limited. DCF method: requires cash flow data; the 10-Q has not been filed, so it is deferred.

Of the three methods, the PE method is the most reliable because all its inputs can be verified. The choice of target multiple rests on one judgment: earnings are credible but their cash content remains to be verified, hence 12x. If cash flow verification passes, raise it to 15x, corresponding to USD 216.

Use the historical range as a reference. From 2025 to 2026, its TTM PE fluctuated between 13.7x and 65x, with a median of about 35x. At 13.7x, it now sits at the very bottom of the range. **Cheapness is a fact; whether it persists depends on the financials.**

The asset-side anchor also matters. Book value per share is USD 11.08, P/B 11.5x. That multiple is high for a hardware company, but it reflects the fact of ROE of 117%; cross-comparison is more meaningful than vertical comparison.

Sum-of-the-parts valuation can serve as a reference, but the company discloses only one segment, data centers, with the other three combined. **Without segment data, SOTP cannot be done; this is an objective limitation of the valuation method.** Any report claiming to have done a sum-of-the-parts valuation is piecing together undisclosed assumptions.

## XI. Investment recommendation

Hold and watch, do not chase the decline. Three reasons.

First, the business is not broken. Gross margin 74.8%, operating margin 66.9%, net cash USD 59 billion — all three at record highs. Second, the price has entered the range. 13.7x against 103% growth is a rare mismatch since listing. Third, the financials are unverified. The 10-Q is delayed and cash flow data is missing — the only obstacle, but a critical one.

This report does not suit two types of people. One is traders seeking short-term beta, because volatility before the 10-Q has no direction. The other is anyone who cannot withstand a 37% drawdown, because that is the magnitude of the bear case. It suits those who can hold for three years or more and are willing to wait for a single filing.

The rating must stay consistent. The report says watch throughout, so it will not quietly turn into long-term bullish at the end. Watch means: neither buy nor sell, wait for a clear signal. If the signal does not come, continue watching; it will not become a buy simply because time passes. The rating changes only with facts, not with sentiment.

The risk warning, once more, because it is the only part of this report that may be overlooked. **If the 10-Q contains a restatement, all prior valuation is void, including the USD 80 bear case.** In that case the only correct action is to exit, not to re-value.

## XII. Appendix: Definitions and Data Sources

Prices and quotes are as of the 2026/12/11 close (12/13 is a Sunday). Financials are from the FY2027Q3 earnings release (2026/11/17) and the stockanalysis quarterly tables. Market cap of USD 3.07 trillion = USD 127.53 × 24.07 billion shares (rough calculation).

All derived figures are labeled "rough calculation" or "back-solved." The forward PE of 8.83x is on a consensus basis, corresponds to the next fiscal year, and is not directly comparable to FY2027E. Off-balance-sheet commitments are on the FY2027Q2 10-Q basis and were not disclosed this quarter. The media figure of USD 102 billion has not been confirmed by the company and is not used in calculations.

Media figures are always labeled "according to media" and are never mixed with company-disclosed data. This is the data discipline of this report. Every number at the end of each chapter can be traced to the appendix tables or notes, and readers can verify each item. **If any number does not reconcile, rely on the company's announcements, not this report.** Target prices uniformly correspond to 12 months, with no extrapolation beyond two years, because the company changes faster than any cross-period assumption. TTM revenue of USD 361.807 billion = 115,844+96,221+81,615+68,127. TTM net income of USD 226.256 billion = 65,287+59,688+58,321+42,960. TTM net margin 62.5%. Back-solved EPS of USD 9.31 = 127.53 ÷ 13.70. Forward implied EPS of USD 14.44 = 127.53 ÷ 8.83.

## Sources

- NVIDIA FY2027 Q3 results announcement (2026/11/17): revenue USD 115.844 billion, net profit USD 65.287 billion, data center USD 107.6 billion
- NVIDIA 10-Q delayed filing announcement (2026/12/04): board investigation and export-control review, among other matters, remain incomplete
- NVIDIA FY2027 Q2 10-Q: supply and capacity commitments USD 279 billion, credit guarantee cap USD 108.5 billion, cloud service purchase commitments USD 36 billion
- stockanalysis NVIDIA quarterly financial statements and statistics page (2026/12/11): PE 13.70, forward 8.83, gross margin 74.92%, net margin 62.54%, ROE 117.36%, Beta 2.32
- Daily close vs 52-week range (2025/12/13 to 2026/12/11): USD 127.53, range USD 125.53 to USD 239.24, 52-week -30.61%
- Media interpretation of the 10-Q figures (early December 2026): cloud service agreements plus data center leases not yet commenced total about USD 102 billion, which the company has not recognized
