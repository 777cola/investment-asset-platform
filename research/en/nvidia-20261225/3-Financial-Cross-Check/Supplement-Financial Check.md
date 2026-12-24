# NVIDIA（NVDA）— Financial Check Supplement

- Research date：2026/12/25
- Price：140.81 USD
- Market cap：Approximately USD 3.39 trillion (24.06 billion shares)

## Notes

Deviation formula |A-B|/A. ROE implies average net assets of 2,262.6/1.174=RMB 192.7 billion; opening net assets, back-solved as 1,927×2-2,665, come to roughly RMB 118.9 billion; both are rough estimates. EV/EBITDA back-solves EBITDA=(33,878-380.2)/13.83=RMB 242.2 billion. PS calculated in-house: 33,878/3,618.1=9.36.

## Dual-source cross-validation (base date 2026/12/23, share price USD 140.81, 24.06 billion shares)

| Metric | Source A (company disclosure) | Source B (own calculation or market data) | Deviation | Process |
|---|---|---|---|---|
| FY2027Q3 gross margin | 74.8% | 866.76 / 1,158.44 = 74.82% | 0.03% | Adopt 74.8% |
| FY2027Q3 EPS | USD 2.70 | 652.87 / 24.18 billion shares = 2.70 | 0.0% | In line, diluted share capital of approximately 24.18 billion shares |
| Market cap | Approximately USD 3.39 trillion | 140.81 × 24.06 billion shares = 3.3878 trillion | 0.06% | Adopt the 3.39 trillion |
| PE(TTM) | 15.4x (market data) | 140.81 / 9.31 = 15.1x | 2.0% | Use 15.4x for the body text and 15.1x for the parallel figure |
| PS | 9.41 | 33,878 / 3,618.1 = 9.36 | 0.5% | Adopt 9.41 |
| ROE | 117.4% (market data) | 2,262.6 / 2,665 (net assets at period end) = 84.9% | 27.7% | 117.4% is on an average net assets basis, as noted in the text |
| Net cash | USD 38.02 billion | 767.3 - 387.1 = 380.2 | 0.0% | Consensus |
| Free cash flow | USD 148.72 billion (TTM) | 1,588.6 - 101.4 (backing out capex) = 1,487.2 | 0.0% | Capex of RMB 10.14 billion is a derived figure |

> Source A is the FY2027Q3 earnings release (11/17) and the 10-Q (12/9); Source B is figures self-calculated from disclosed absolute numbers or taken from market-data feeds. Deviation = |A-B|/A.

## How to verify: two types of metrics, two sets of methods

Verification falls into two categories. The first covers the four basic arithmetic checks within the financial statements — gross margin, EPS, market cap, net cash and free cash flow — recalculated from the absolute figures disclosed in the 10-Q and then compared with the ratios provided by the company or the market data provider. The second covers the market-side TTM metrics — PE, PS and ROE — back-solved from market cap against TTM net income, revenue and net assets. The uniform reference date is the close on December 23, 2026, with a share price of USD 140.81 and 24.06 billion shares outstanding. The principle is that every ratio must be reconcilable to absolute figures; any figure that cannot be reconciled does not enter the main text.

## The two instances where the deviation exceeded 1% can both be explained

The first discrepancy is ROE. Market data shows 117.4%, but using period-end net assets gives only 84.9%. Backing out period-end net assets of USD 266.5 billion from the PB of 12.71, and dividing TTM net profit of USD 226.26 billion by that gives 84.9%. The implied net assets behind 117.4% are USD 192.7 billion (rough calculation), i.e. the average of beginning and end of period. Both figures are correct; they differ in basis: ROE uses average net assets, PB uses period-end net assets. Net assets grew from about USD 119 billion to USD 266.5 billion during the year (rough calculation), indicating the denominator is expanding rapidly, so next year's ROE will be diluted even if profit does not decline. The second discrepancy is PE. 140.81 divided by 9.31 equals 15.1x, while market data shows 15.4x, a 2.0% difference. The gap stems from rounding of TTM EPS and the diluted share count basis; the main text uses 15.4x throughout while also stating 15.1x as the self-calculated figure.

## All other items: deviations within 0.5%

Gross margin: 866.76 divided by 1,158.44 equals 74.82%, versus 74.8% disclosed, a 0.03% difference. Market cap: 140.81 times 24.06 billion shares equals RMB 3.3878 trillion, versus RMB 3.39 trillion disclosed, a 0.06% difference. PS: 33,878 divided by 3,618.1 equals 9.36, versus 9.41 on the market data side, a 0.5% difference. Net cash: 767.3 minus 387.1 equals 380.2, an exact match. Free cash flow: 1,588.6 minus 1,487.2 equals 101.4, implying capex of RMB 10.14 billion; this figure has no second source and is flagged as "derived". EV/EBITDA of 13.83 implies TTM EBITDA of RMB 242.2 billion (rough calculation), consistent in magnitude with TTM net profit of RMB 226.26 billion plus tax and D&A; the company does not disclose it separately, so it is used only for magnitude checks and not cited in the main text.

## The final adopted basis, and the four items that cannot be verified

Basis of preparation: revenue, gross profit, operating income, net income, EPS, receivables, inventory, deferred revenue, debt, buybacks and off-balance-sheet commitments are all taken as reported in the 10-Q and the press release. Valuation multiples use market data, with the reference date noted. Any derived figures are labelled "rough calculation" or "derived", including capex of RMB 10.14 billion, EBITDA of RMB 242.2 billion and average net assets of RMB 192.7 billion. Four items could not be verified: the specific scope of the material weakness in internal control, the status of the three regulatory investigations, the amount of the export-control fine, and the counterparty terms of the RMB 668 billion in off-balance-sheet commitments. For these four items the company's disclosure is the only source and cannot be cross-checked. The approach is not to ignore them but to fold them into a valuation discount: a neutral scenario applies a 12x forward PE, with nothing above 15x.

## Among the cross-checks across the three statements, one is tight

The income statement ties to the cash flow statement: TTM net profit of RMB 226.26 billion against operating cash flow of RMB 158.86 billion, a ratio of 0.702, with the RMB 67.4 billion gap sitting in receivables and inventory. The cash flow statement also ties to the balance sheet: operating cash flow of RMB 158.86 billion less capex of RMB 10.14 billion gives free cash flow of RMB 148.72 billion; buybacks of RMB 22.2 billion in the period used only the current quarter's quota, leaving RMB 227.3 billion. The tight spot is deferred revenue. It fell from RMB 6.4 billion in July to RMB 4.9 billion, a decline of 23.4%. This liability is customer prepayments for next quarter's revenue, so its contraction signals that the pace of prepaid orders is slowing, and prepaid orders are the earliest indicator in a business like AI servers, where production is scheduled by rack. If deferred revenue falls below RMB 4.0 billion in the next 10-Q, item 5 goes from borderline to fail.

## Sources

- NVIDIA FY2027 third-quarter results and press release (quarter ended October 25, 2026), November 17, 2026
- NVIDIA 10-Q (quarter ended October 25, 2026), filed December 9, 2026
- NVIDIA 8-K (10-Q delay announcement), December 4, 2026
- Written testimony of Jensen Huang to the US House Permanent Select Committee on Intelligence, December 10, 2026
- Jensen Huang's year-end letter (Vera Rubin in full production, SpaceX space computing platform), December 21, 2026
- Public market data (December 23 close of USD 140.81, market cap, PE, PB, PS, EV/EBITDA, ROE), December 23, 2026
- Public reports on export-related statements following the G20 meeting between the Chinese and US heads of state in Miami, December 17, 2026
- Micron Technology FY2027Q1 earnings call (HBM 2027 capacity sold out, TAM approaching USD 200 billion), December 17, 2026
