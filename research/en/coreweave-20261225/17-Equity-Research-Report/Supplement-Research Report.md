# CoreWeave（CRWV）— Research Report Supplement

- Research date：2026/12/25
- Price：55.74 USD
- Market cap：Approximately USD 31 billion (556.13 million shares)

## Notes

This report's 12 chapters follow the brokerage convention, with figures consistent with the main report: the Q3 2026 earnings release (11/10), the earnings call (11/10), Reuters' customer and debt review (10/15), Boardroom Alpha's governance research (10/19), the USD 4.3 billion investment-grade loan in the week of 12/14, removal from the Nasdaq 100 on 12/21, and stockanalysis closing data as of 2026/12/23. The 2024 revenue of USD 1.915 billion and net loss of USD 863 million are the company's historical disclosed figures, used solely as an industry comparison reference.

## Earnings Forecast and Key Assumptions (Rough Estimate)

| Project | 2026E | 2027E | Basis of presentation and assumptions |
|---|---|---|---|
| Operating revenue | USD 13.0–13.3 billion | USD 20 to 25 billion | For 2026, use the company's November 10 guidance. For 2027, a rough estimate based on roughly RMB 43 billion of backlog to be recognized within two years and incremental renewals in 2027; this is not company guidance |
| Gross margin | Approximately 67% | 62% to 68% | For 2026, extrapolate using Q3's 67.7%; for 2027, it depends on the sequencing of new-unit depreciation and old-unit contract renewals |
| Adjusted EBITDA | Approximately USD 6 to 7 billion | No guidance provided | For 2026, a rough estimate based on the quarterly trajectory of RMB 1.51 billion in Q2 and RMB 1.91 billion in Q3 |
| Net profit (GAAP) | Still loss-making | Still loss-making | The company guides to adjusted net profit turning positive in the first half of 2028; no timeline is given for GAAP profitability or cash flow breakeven |
| Capital expenditure | Approximately USD 33 to 35 billion | No guidance given | 2026, rough estimate based on USD 28.6 billion of equipment spending in the first three quarters and the Q4 delivery pace (equipment procurement basis) |
| Free cash flow | Still negative | Still negative | TTM is already at -USD 20.42 billion; turning positive requires more than doubling operating cash flow |

> The 2027 forecast is a rough estimate by this report, not company guidance. Equipment procurement and cash flow statement bases differ; TTM cash capex is USD 27.62 billion (derived)

## Three-scenario valuation (EV/2026E revenue multiple method)

| Scenario | Key assumptions | Target price | Relative to USD 55.74 |
|---|---|---|---|
| Pessimistic | Financing window tightening; new DDTL priced at SOFR plus more than 500 basis points; 2027 renewal pricing below current levels; 5.6x EV/revenue | USD 18 | -67.7% |
| Neutral | The USD 4.3 billion investment-grade loan lowers costs, Q4 revenue lands within guidance, and valuation returns to Oracle's level of 6.8x | USD 48 | -13.9% |
| Optimistic | Adjusted net profit turns positive earlier, in H1 2028; 130,000 GPUs renewed at current prices; new loan cut to SOFR plus 225 basis points; assigned 8.6x | USD 90 | +61.5% |

> 2026 revenue uses the midpoint of company guidance, USD 13.15 billion. Target price = (target EV − net debt of USD 6.199 billion − other USD 1.06 billion) ÷ 556.13 million shares. Probability-weighted USD 45.9 (weights 35/45/20)

## I. Company Overview

CoreWeave is a US-listed AI cloud service provider founded in 2017. It listed on Nasdaq on March 28, 2025 under the ticker CRWV, pricing its IPO at USD 40, selling 37.50 million shares and raising USD 1.5 billion. The company was formerly Atlantic Crypto; it shut down its mining business in 2022 and converted its fleet to GPU compute leasing.

As of September 30, 2026, the company operated over 1.7GW of active power and had 4.6GW contracted, of which more than 1.3GW is located in Canada, Europe and Asia, with 2,189 employees. It closed at USD 55.74 on December 23, 2026, implying a market cap of about USD 31 billion (556.13 million shares). Major customers include Microsoft, OpenAI, Meta, Anthropic and a group of enterprise clients.

On ownership, the three founders Michael Intrator, Brian Venturo and Brannin McBee control about 71% of voting power through super-voting shares carrying 10 votes each (roughly 20% of the equity, as of April 2026).

On products, the company sells bare-metal GPU compute leased by the week or month. Its main configurations are Nvidia GB200 NVL72, HGX H100 and H200, with the Vera Rubin architecture added in 2026. The software layer consists of Weights & Biases, acquired in May 2025, and the in-house Forge platform, letting customers run training and inference directly on managed clusters. Based on October 2026 market data, the company has 2,189 employees, implying quarterly revenue of USD 1.67 million per employee (rough calculation).

## II. Industry Analysis

AI compute leasing is one of the fastest-growing asset-heavy industries from 2024 to 2026. Demand is driven by large-model training and inference, and the clearest signal in 2026 is that the supply bottleneck has shifted from GPUs to power: 4.6GW contracted implies the output of four large power plants, and grid-connection approval takes two to three years.

Price signals support the supply-demand read. CoreWeave raised prices across its full product line by about 25% in July 2026, with a further 10% increase at quarter-end; in Q3, H100 and older Hopper cards rose 30% to 50% quarter over quarter, and management said capacity is essentially sold out through 2027.

Value distribution along the supply chain works against the leasing segment. At the furthest upstream, Nvidia posted an FY2027Q3 gross margin of 74.8% and ROE of 117.4%, while Micron posted an FY2027Q1 gross margin of 86.7% and ROE of 104.5%; the two captured most of the cash in this cycle. The midstream leasing segment has a gross margin of 67.7%, but ROE of -64.0%.

Cyclically, this round looks more like 1999, the year of laying fiber, than 2001, the year of liquidation: prices are rising, inventory is zero, and financing is tightening. The topping signal is prices starting to fall, not financing getting more expensive. Based on 4.6GW of contracted volume and the 2028 capacity deployment pace, the real inflection point is more likely after 2028 than in 2026.

## III. Business Model

The company runs a business of "borrowing to buy machines, leasing them under contract, and earning the time spread." The typical structure: take a customer's four-to-five-year contract to a bank for a delayed draw term loan (DDTL), borrowing 70% to 100% of the capital expenditure, buy GPUs, build data centers, connect power, service principal and interest out of rental income, and when the contract expires the debt is cleared and the equipment reverts to the company.

This "debt follows the contract" design lets the company operate under USD 66.22 billion of debt, having repaid more than USD 4 billion under this mechanism, including nearly half of the first two, most expensive DDTLs. The other half of funding comes from customer prepayments: 70% of 2026 transactions collected prepayments, with roughly USD 9 billion of prepayments and deposits still to arrive over the next three months.

Long-term revenue certainty is provided by a backlog of USD 132.5 billion, of which about USD 43 billion is expected to be recognized within two years. The risk sits with shareholders: 130,000 GPUs mature in 2027 and about 170,000 in 2028, and residual value and renewal pricing will determine the second curve for these assets.

The cash flow structure can be put more plainly: revenue is collected monthly, interest is paid quarterly, principal amortizes with the contract term, and capital expenditure is front-loaded in one lump. So the first year after a new unit enters service is always net cash outflow, turning positive only in the latter half of the contract term. Based on 4.6GW contracted and 1.7GW active, roughly 2.9GW is still under construction or awaiting power connection (rough estimate), so the company is in the early stage of this cycle, which is why free cash flow is negative USD 20.42 billion.

## IV. Financial Analysis

2026Q3 revenue was USD 3.661 billion, +168% YoY and +42% QoQ, above the upper end of guidance. Gross profit was USD 2.478 billion, gross margin 67.7%. Operating profit was USD 207 million, operating margin 5.7%. Net loss was USD 709 million, net margin -19.4%, loss per share USD 1.27. Company-defined adjusted operating profit was USD 379 million, a USD 172 million gap versus GAAP, mainly from share-based compensation and acquisition amortization.

On cash flow, TTM operating cash flow was USD 7.20 billion, capex about USD 27.62 billion (derived), free cash flow -USD 20.42 billion. On the balance sheet, total debt was USD 66.22 billion, cash USD 4.23 billion, net debt USD 61.99 billion, Debt/EBITDA 8.67x, current ratio 0.44, interest coverage negative, ROE -64.0%.

Cost of debt is improving: weighted average cost 7.9%, down 250 basis points YoY. In the week of December 14, the company signed a USD 4.3 billion investment-grade loan aimed at further lowering costs. Share count was 556.13 million shares, +45.7% YoY, another cost that cannot be ignored.

The quarterly trajectory is consistent: Q1 revenue USD 1.89 billion (derived), Q2 USD 2.578 billion (derived), Q3 USD 3.661 billion, with QoQ growth of about 42%, indicating growth came mainly from new units coming online rather than price increases. Adjusted operating margin went from 1% in Q1 and 5% in Q2 to 10.4% in Q3, so operating leverage is indeed working, the most concrete piece of evidence for the bulls.

## V. Management

All three founders are former commodity traders from Natsource; they founded Atlantic Crypto in 2017 and pivoted to computing power in 2022. Intrator serves as Chairman and CEO, Venturo oversees strategy and technology, and McBee handles development and financing communications. CFO Nitin Agrawal took office in March 2024, previously working in finance at Google Cloud and AWS and serving as CFO at Mapbox.

On operational execution, revenue met or exceeded guidance in all four quarters of 2026. However, full-year guidance was cut in November 2025, and equipment spending ultimately came in at USD 10.3 billion, below the reduced USD 12 to 14 billion range, triggering a shareholder class action in January 2026.

On capital allocation, buybacks were zero and dividends were zero; the founders sold a combined USD 3.3 billion after the IPO and executives sold a combined USD 4.1 billion, with no purchases by directors or officers. On governance, 71% of voting power is concentrated, and the USD 9 billion acquisition of Core Scientific was rejected by the target's shareholders. Overall score 5/10.

Three roles on the governance structure are worth remembering: the three independent directors Glenn Hutchins (Lead Independent Director and Chair of the Compensation Committee), Karen Boone (Chair of the Audit Committee) and Meg Whitman (Chair of the Nominating Committee) all joined on the eve of the 2025 IPO. Audit sign-off responsibility rests with Boone, whose record shows about USD 500,000 in purchases and USD 1.2 million in sales. This board only took shape in 2025 and has not yet been through a full credit downturn cycle.

## VI. Growth drivers

The first driver is the 2027 renewals. More than 130,000 GPUs under contracts expiring in 2027 have already repaid their loans under the DDTL structure, so renewals require almost no incremental capex. The company says that at current prices this could add close to USD 4 billion in annualized revenue, accumulating to close to USD 10 billion by 2028. This is the most certain driver, and also the one most dependent on price assumptions.

The second driver is enterprise and sovereign customers. More than half of new customers added in 2026 came from outside AI labs and the technology sector; 10% of the Fortune 500 are now customers, and 70% of new cloud customers use the Forge platform. This segment carries lower unit prices and higher dispersion, but it reduces the 67% concentration in Microsoft.

The third driver is overseas capacity. Of 4.6GW of contracted power, more than 1.3GW is overseas; the company entered Indonesia and India in the third quarter and expanded its footprint in Denmark and Spain. Power prices and approval timelines for overseas projects are variables, and are key to whether growth can extend into 2028.

All three drivers share one premise: prices do not fall. The 2027 renewals add USD 4 billion in annualized revenue at current prices, enterprise customers sign at current prices, and overseas capacity is sold at current prices. If prices fall, all three are discounted at once. This report therefore puts the "2027 renewal price" on the first line of the watch calendar, rather than treating the USD 132.5 billion backlog as a commitment already in hand.

## VII. Competitive landscape

Competition falls into three categories. Independent neoclouds: Nebius, IREN, Lambda, Crusoe, with overlapping fleets and customers; in the October 2026 selloff, Nebius fell 30% in a single month. Legacy software vendors moving into cloud: Oracle OCI revenue +146%, RPO USD 638 billion, interest coverage 4.92x, EV/revenue 6.72x. Hyperscalers building in-house: Microsoft Azure, Amazon AWS, Google GCP, which are both customers and substitutes.

The most dangerous competitor is Oracle. Its AI capex is underpinned by two decades of enterprise software cash flow, its funding cost is half as high, and its customer base is more diversified. On a like-for-like EV/revenue basis, the market assigns Oracle 6.72x and CoreWeave 7.15x, giving the higher valuation to the weaker balance sheet.

Moat score 20/50: brand 4, cost 5, network effects 2, switching costs 6, licences 3. The real barriers are delivery speed, financing structure and the Nvidia relationship, all three of which can be replicated with the same money.

Ranking participants by cost of capital: hyperscalers (investment grade, lowest cost) over Oracle (near investment grade, interest coverage 4.92x) over independent neoclouds (S&P B+, weighted cost 7.9%). This ranking determines who can survive a credit contraction, and who takes CoreWeave's share under stress. Its funding cost is double Oracle's, which is a matter of scale and rating, not management.

## VIII. Risk factors

First, refinancing risk. Total debt of USD 66.22 billion, with USD 10.6 billion maturing before the end of 2027; unsecured bond yields exceeded 15% in mid-October 2026, CDS at roughly 1,000 basis points, S&P rating B+. Second, customer concentration. Microsoft accounted for 67% of 2025 revenue, and the top three customers accounted for 72% in 2026Q2; loan covenants allow cash to be withheld if customer contracts run into trouble.

Third, residual value risk. 130,000 GPUs come up for renewal in 2027 and 170,000 in 2028, and renewal pricing is the entire basis of the company's optimistic scenario. Fourth, dilution risk. Share count +45.7%, plus USD 7.2 billion of convertible bonds that convert as the share price rises. Fifth, governance and litigation. The founder holds 71% of voting power, and a January 2026 class action remains unresolved. Sixth, index and liquidity. Removed from the Nasdaq 100 on 12/21.

The single most important warning is written into the loan documents: lenders can withhold cash if customer contracts run into trouble. That means revenue risk and cash flow risk arrive at the same time.

A rough stress test: if revenue stalls at USD 13.15 billion, gross margin falls to 60%, and cash interest is counted at USD 5.2 billion, the annual cash shortfall approaches USD 10 billion, which must be covered by the DDTL and prepayments. If it can be covered, the company survives and equity keeps diluting. If not, the cash-retention covenant is triggered and the USD 4.04 billion of net assets is wiped out first. Neither outcome is friendly to shareholders; the only difference is a slow death versus a fast one.

## IX. Earnings Forecast

For 2026 we use company guidance of USD 13.0–13.3 billion; Q3 already delivered USD 3.661 billion, implying USD 4.87–5.17 billion for Q4. Using a gross margin of around 67%, adjusted EBITDA on the quarterly trajectory comes to roughly USD 6.0–7.0 billion. Net income remains a loss, capex on an equipment-purchase basis is about USD 33–35 billion, and free cash flow is still negative.

For 2027 we model revenue of USD 20–25 billion on two bases: about USD 43 billion of the USD 132.5 billion backlog is expected to be recognized within two years, and the renewal of 130,000 GPUs in 2027 brings close to USD 4 billion of annualized incremental revenue. This is not company guidance; on 11/10 the company gave only more than a doubling of 2027 adjusted EBITDA after interest and a turn to positive adjusted net income in the first half of 2028.

The direction of the income statement is a narrowing loss, not a turn to profit. Net income turns positive only in 2028, and free cash flow later still. Any model assigning a positive P/E to 2027 is pulling forward a 2028 promise.

Putting the quarters together: Q4 revenue of USD 4.87–5.17 billion corresponds to USD 13.0–13.3 billion for the full year. USD 20–25 billion for 2027 implies an average of USD 5.0–6.25 billion across the four quarters, which connects with Q4's USD 4.87–5.17 billion — the reason this report considers that range credible. On net income, the company says 2027 adjusted EBITDA after interest will more than double, but the GAAP income statement will still be weighed down by depreciation and interest, so 2027 most likely remains a loss.

## X. Valuation

GAAP loss, so PE is meaningless. Use EV/2026E revenue: EV of USD 94.05 billion against a 2026 revenue guidance midpoint of USD 13.15 billion, or 7.15x. Compare with Oracle at 6.72x. Three scenarios: bear 5.6x, base 6.83x, bull 8.6x, corresponding to USD 18, 48 and 90, and market caps of USD 10 billion, 26.7 billion and 50 billion.

The base case of USD 48 means "back to Oracle's level," not a discount. Assigning probabilities of 35%, 45% and 20%, the weighted target is USD 45.9, 17.6% below the December 23 close of USD 55.74. Upside to USD 90 is +61.5%; downside to USD 18 is -67.7%.

Another reference point is PB: 7.67x. Net assets are only USD 4.04 billion and are still being eroded by losses. On PB, there is no "asset" in this stock's price at all — only "future".

A sensitivity check: if 2026 revenue comes in at only USD 12.5 billion, USD 0.5 billion below the low end of guidance, EV/revenue rises from 7.15x to 7.52x (rough calculation), because the denominator shrinks while EV stays unchanged. That is why the Q4 figure of USD 4.87 billion to 5.17 billion matters: it is not a single quarter's number but the last piece of the entire valuation denominator. Conversely, if Q4 comes in at USD 5.2 billion, full-year revenue reaches USD 13.3 billion and the multiple falls back to 7.07x.

## XI. Investment recommendation

Rating "Avoid, do not build a position", neutral target price USD 48, 0% position. Six gates 27/60, two of seven hard metrics passed, neither screening tool passed.

The reason for not changing the call is not bearishness on its business, but a mismatch between price and risk. Its orders are real, capacity through 2027 is sold out, and two price increases in July and at quarter-end are all signals. But its net debt of USD 61.99 billion, TTM free cash flow of -USD 20.42 billion, and negative interest coverage are also signals. Both sets of signals point to the same conclusion: demand is real, shareholder returns are negative.

Three hard conditions for changing the call: TTM free cash flow turning positive on a quarterly basis, net debt/EBITDA below 3x, and interest coverage above 3x. Once all three are met simultaneously, the price ceiling is USD 40 and the position cap is 2%. If an investment-grade customer defaults or the DDTL triggers a cash retention clause, stop coverage and no longer discuss price.

Address different types of investors separately. Investors with AI infrastructure exposure do not need CRWV to add exposure; Nvidia at 15.4x PE and Micron at 7.0x PE are more consistent with discipline along the same chain. Investors without AI exposure should, if buying at all, buy upstream first, not the leasing segment. For credit research investors, CRWV's unsecured bond yields and CDS are the best thermometer of this cycle, far more useful than the share price.

## XII. Appendix: Definitions, Conversions and Data Sources

Price: USD 55.74 at the December 23, 2026 close, +6.64% on the day; 52-week high USD 138.25, low USD 37.40, 59.7% below the high. US markets are closed or on a half-day on December 25 and December 24, 2026; this report uses the December 23 close throughout.

Conversions: market cap USD 30.999 billion (55.74 × 556.13 million shares). EV USD 94.05 billion; the USD 1.06 billion gap versus market cap plus net debt of USD 92.99 billion is other items (not broken out in the workpapers). Net assets USD 4.04 billion (31.0 ÷ 7.67). EBITDA on two bases: TTM USD 5.22 billion (94.05 ÷ 18.03) and annualized USD 7.64 billion (66.22 ÷ 8.67). TTM revenue USD 9.63 billion (31.0 ÷ 3.22).

Derived figures: Q2 2026 revenue USD 2.578 billion (+42% QoQ), Q1 USD 1.89 billion and 2025Q4 USD 1.50 billion (backed out from full-year guidance), 2026Q4 implied USD 4.87–5.17 billion, TTM capex USD 27.62 billion, TTM net loss in the USD 2.6–3.0 billion range. Sources are listed in this report's source list, including the November 10 results and conference call, Reuters October 15, Boardroom Alpha October 19, announcements in the week of December 14, Nasdaq index changes and December 23 closing data.

Terminology: DDTL is a delayed draw term loan, drawn by project and repaid from contracted cash flows. Backlog is the remaining performance obligation on signed contracts. Adjusted operating income is operating income before share-based compensation and acquisition amortization. EBITDA has two bases in this report, TTM USD 5.22 billion and annualized USD 7.64 billion, each labeled where it appears in the text. All figures marked "derived" or "rough estimate" are not company-disclosed values.

Note on the report date: US markets are closed on December 25, 2026, and December 24 is a Christmas Eve half-day; all prices, market caps and gains in this report use December 23 closing data, with no market data, announcements or news after December 23. This treatment is consistent across all 18 modules of the full set.

## Sources

- CoreWeave Q3 2026 earnings report and results release (2026/11/10)
- CoreWeave Q3 2026 Earnings Call Transcript (November 10, 2026)
- Reuters"CoreWeave's AI contracts and the lenders financing its build-out" (2026/10/15) 
- Boardroom Alpha"Who is steering CoreWeave through the selloff, and their record so far" (2026/10/19) 
- The company's USD 4.3 billion investment-grade delayed-draw term loan announced during the week of December 14, and the share price falling below its USD 40 issue price (December 2026)
- Nasdaq 100 Index annual reconstitution results: CoreWeave formally removed on 2026/12/21 (December 2026)
- stockanalysis.com CRWV statistics page and quarterly financial table (as of the December 23, 2026 close)
- CoreWeave FY2025 annual report and March 2025 prospectus: customer concentration and share capital structure basis
