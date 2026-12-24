# Micron Technology（MU）— Financial Check Supplement

- Research date：2026/12/25
- Price：771.03 USD
- Market cap：Approximately USD 871.3 billion (1.13 billion shares)

## Notes

Deviation calculation: EPS 41.19 vs 39.93 is +3.15%. Market cap 8,836 vs 8,713 is +1.41%, implied share count 1,269.4/110.78 = 1.146 billion shares. Capex of RMB 38.53 billion is derived as TTM operating cash flow of RMB 129.51 billion minus FCF of RMB 90.98 billion. Period-end ROE of 69.2% = 1,269.4/1,834, also derived.

## Dual-source comparison table (FY2027Q1, as of 2026/12/3)

| Metric | Source A (company disclosure) | Source B (third-party conversion) | Deviation | Processing |
|---|---|---|---|---|
| Operating revenue | RMB 63.61 billion | RMB 63.61 billion | -0.005% | Adopt RMB 63.613 billion |
| Gross profit | RMB 55.165 billion | RMB 55.16 billion | -0.01% | Adopted RMB 55.165 billion, gross margin 86.7% |
| Net profit | RMB 47.211 billion | RMB 47.19 billion | -0.04% | Adopt RMB 47.211 billion |
| Earnings per share | 41.19 (GAAP)  | 39.93 (adjusted) | +3.2% | The two sets are presented side by side; PE uses GAAP |
| Total market capitalization | RMB 871.3 billion (771.03 × 1.13 billion shares) | RMB 883.6 billion (771.03 × 1.146 billion shares) | +1.4% | Use RMB 871.3 billion; state share capital as 1.13 billion |
| TTM net profit | RMB 126.94 billion | RMB 127 billion | +0.05% | Adopt RMB 126.94 billion |
| Net cash | RMB 117.9 billion | 1,226.4 − 47.4 = RMB 117.90 billion | 0 | Internal cross-checks pass |
| Quarterly capital expenditure | Not separately disclosed | 1,295.1 − 909.8 = RMB 38.53 billion (derived) | — | Flagged for reverse inference; excluded from valuation |

> Source A reflects company filings and earnings-call figures; Source B reflects same-basis conversions from third-party aggregation platforms. Deviation is Source B relative to Source A.

## The two instances where the deviation exceeds 1% are both definitional issues

The 3.2% gap in EPS is the most easily misread item. USD 41.19 is GAAP, USD 39.93 is adjusted, with the adjustment mainly stock-based compensation expense. The company reported both; the analyst consensus of USD 38.34 corresponds to the adjusted basis, so the "above consensus" claim uses 39.93 versus 38.34. Calculating PE on GAAP, 771.03 divided by 110.78 gives 6.96x. On an adjusted basis, it gives 7.2x. Both are around 7x, so the direction is unchanged.

The 1.4% gap in market cap is more interesting. TTM net profit of RMB 126.94 billion divided by TTM EPS of 110.78 implies 1.146 billion shares. That differs from 1.13 billion shares by 1.4%, because EPS uses the fiscal-year weighted-average diluted share count, while market cap must use the latest shares outstanding. For valuation I always use 1.13 billion shares, because that corresponds to the shares outstanding today. For PE checks I use 1.146 billion shares, because EPS is on that basis. Mixing the two produces numbers like a 6.87x PE that look cheaper but do not hold up.

## Cross-check: the three figures are internally consistent

Gross margin: 551.65 divided by 636.13 equals 86.72%, consistent with the disclosed 86.7%. Net cash: 1,226.4 minus 47.4 equals RMB 117.90 billion, consistent with the disclosed RMB 117.9 billion. TTM net profit of RMB 126.94 billion divided by ROE of 104.5% gives average net assets of RMB 121.5 billion, which, alongside the period-end net assets of RMB 183.4 billion implied by the 4.75x PB, implies opening net assets of only about RMB 60 billion. The three equations reconcile with one another, indicating no internal inconsistencies in this set of figures.

One caveat: the 104.5% ROE uses average net assets, not period-end net assets. On a period-end basis, 1,269.4 divided by 1,834 is only 69.2%. This is the point the report returns to repeatedly: a 7x PE and a 4.75x PB are not contradictory; the gap between them is precisely the growth in net assets over the year.

## The final adopted methodology

The income statement uses GAAP, with EPS shown in two columns; market cap of RMB 871.3 billion against 1.13 billion shares; dividends and buybacks taken from company announcements; capex used only for reverse-derivation. The USD 160 EPS in the three scenarios is this report's own estimate, explicitly labelled as a rough calculation and not presented as a company-disclosed figure.

One more point: it does not matter that there is no second source. The 115-day inventory turnover has only one source, the company's own disclosure. I discuss this figure in the financial statement deep dive and exclude it from valuation. If a single-source figure enters the valuation, the entire scenario set wobbles with it, which is not a worthwhile trade-off.

## Why not use another price check

Some will ask why not simply use the share price as a check. On 12/23 it closed at 771.03, down 0.37%; on 12/18 it closed at 806.37, down 6.2%; on 12/17 it closed at 859.81, up 7.2%. Over three days the price moved 11% while not a single fundamental figure changed. Backing out fundamentals from price over those three days would yield three mutually contradictory conclusions. This report therefore uses price only to calculate market cap and relative upside, not to calibrate earnings.

The other item left uncross-checked is the date corresponding to the 52-week high of USD 1,255.00. That figure carries no date in the working papers; I use it to calculate the 38.6% drawdown, not to infer what happened at the time. One rule of data discipline is "one number, one source," and an implicit second is "one number, one use." Both must be observed.

## Sources

- Micron Technology FY2027Q1 results and earnings call (quarter ended December 3, 2026, reported December 17, 2026): revenue RMB 63.61 billion, gross margin 86.7%, net income RMB 47.21 billion, EPS 41.19
- Micron Technology FY2027Q2 revenue guidance of USD 66.5 to 69.5 billion, 2027 HBM capacity sold out (December 17, 2026 earnings call)
- BRIEF_20261225 batch data worksheet (2026/12/25): share price 771.03, market cap RMB 871.3 billion, PE 7.0x, PB 4.75, ROE 104.5%, net cash RMB 117.9 billion
- stockanalysis.com Micron (MU) financial and valuation summary (retrieved December 23, 2026): TTM revenue RMB 183.16 billion, TTM net income RMB 126.94 billion, TTM EPS 110.78
- Micron Technology FY2016 to FY2023 annual reports (10-K, public disclosure): historical net profit and gross margin cycle
- Public reports and industry summaries (2026): DRAM contract prices rose 60% to 70% early in the year, NAND rose more than 100%, and the HBM 2027 TAM approaches USD 200 billion
