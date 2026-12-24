# CoreWeave（CRWV）— Industry Chain Supplement

- Research date：2026/12/25
- Price：55.74 USD
- Market cap：Approximately USD 31 billion (556.13 million shares)

## Notes

NVIDIA FY2027Q3 data (reported 2026/11/17), Micron FY2027Q1 data (reported 2026/12/17) and Oracle FY2027Q2 data (reported 2026/12/14) are all drawn from the same batch of working papers. CoreWeave customer and contract data come from Reuters on 2026/10/15 and the company's 2026/11/10 conference call. Qualitative judgments on supply-chain gross margins are the views of this report.

## Value distribution across the AI computing power supply chain

| Segment | Representative companies | Value or gross margin | Bargaining power |
|---|---|---|---|
| Upstream GPU | NVIDIA | Gross margin 74.8%, ROE 117.4% (FY2027Q3) | Exceptionally strong |
| Upstream HBM and memory | Micron, SK hynix, Samsung | Micron gross margin 86.7%, ROE 104.5% (FY2027Q1) | Extremely strong |
| Upstream: cabinet and server assembly | Hon Hai, Wiwynn, Supermicro (not covered in this batch) | Assembly-stage gross margin in the single digits to mid-teens (qualitative) | Weak |
| Upstream Power and Data Centers | Power companies, data center developers | The 4.6GW of contracted power is a hard constraint, with grid-connection cycles of two to three years | China |
| Midstream independent computing-power leasing | CoreWeave, Nebius, IREN, Lambda | CoreWeave gross margin 67.7%, net margin -19.4%, ROE -64.0% | In the medium term, strong versus downstream and weak versus upstream |
| Midstream — Hyperscale Cloud | Microsoft, Amazon, Google, Oracle | Oracle gross margin 58.7%, ROE 31.6%, interest coverage 4.92x | Strong |
| Downstream AI labs | OpenAI, Anthropic, xAI | OpenAI's cumulative contracts total about USD 22.4 billion, with payments reliant on financing | Strong; suppliers can be switched at any time |
| Downstream enterprise and sovereign clients | 10% of the Fortune 500, Indonesia and India projects | In 2026, more than half of new customers came from AI labs and outside technology | China |

> NVIDIA, Micron and Oracle data are taken from the same batch of working papers (as of the 2026/12/25 report date). No data for this batch is available for the rack assembly segment, which is positioned qualitatively only

## Upstream: all three have gross margins above 74%, and they take their cut first

Pricing power at the very top of this chain is strong enough that it needs no discussion. Nvidia posted FY2027Q3 gross margin of 74.8%, ROE of 117.4%, and quarterly revenue of USD 115.8 billion, up 103.2% year over year; Micron posted FY2027Q1 gross margin of 86.7%, ROE of 104.5%, and revenue of USD 63.6 billion, up 366% year over year. Every card and every HBM chip in CoreWeave's fleet is bought from these two, so its gross margin ceiling is set upstream.

One layer down is rack and server assembly, where Foxconn, Wiwynn and Supermicro fit GPUs, CPUs, networking and power supplies into racks. Gross margins here run from single digits to the teens, and bargaining power is the weakest. One layer further is power and data centers: 4.6GW of contracted power implies the output of roughly four large thermal plants or two large nuclear plants, and grid connection permits take two to three years. Bargaining power at this layer sits with utilities and landowners.

CoreWeave's response is to design its own racks, build its own networking and lock in long-term power leases, internalizing whatever it can. The result is a gross margin of 67.7%, 9 percentage points above Oracle. The cost is capex of USD 27.62 billion a year and free cash flow of -USD 20.42 billion.

## Midstream: standing on the thinnest layer, earning money from maturity mismatch

CoreWeave's position in the chain can be drawn as a line: it buys cards from Nvidia, buys power from utilities, leases data center space from industrial real estate, assembles the three into 1.7GW of compute, and leases it to Microsoft, OpenAI and Meta on four- to five-year contracts. Upstream takes cash, CoreWeave takes depreciation, downstream takes the option.

Why is this layer thin? Because it is squeezed from both ends at once. Upstream pricing is a hard cost; when prices rise, it can only accept them passively. Downstream customers are far larger than it is: Microsoft paid it 67% of its 2025 revenue, then turned around and built its own fleet on Azure. Customers use it for a very concrete reason: they cannot keep up with the buildout pace. Once customers finish building, its bargaining power gets discounted.

The company's response is to turn itself into a "collateralized asset," locking down cash flow through orders, prepayments and the DDTL. The design is smart from a credit standpoint: when the contracts expire, the debt is repaid and the equipment belongs to the company. But it ties the company's fate to contract renewals: 130,000 GPUs expire in 2027 and 170,000 in 2028, and the renewal price is both its second growth curve and its biggest uncertainty.

## Downstream: customers are larger than it, and have more choices

Downstream concentration is the most asymmetric feature of this chain. Microsoft accounted for about 67% of CoreWeave's revenue in 2025 (62% in 2024), and the top three customers accounted for 72% in Q2 2026. OpenAI committed USD 11.9 billion in March 2025, added USD 4 billion in May and USD 6.5 billion in September, for a cumulative total of about USD 22.4 billion. Meta committed USD 14.2 billion through 2031, then added USD 21 billion on April 9, 2026 through December 2032. Nvidia has committed to buy up to USD 6.3 billion of unsold compute through 2032 — a supplier backstop for its customer, and a footnote to the circular deals.

What these customers share is that they are building their own data centers and raising their own financing. OpenAI is building Stargate, Microsoft has Azure, Meta has its own fleet. Paying CoreWeave is an expedient for them, not a long-term dependency. That determines that CoreWeave's pricing power is cyclical, not structural.

New downstream customers are filling some of the gap. The company says more than half of its 2026 customer additions came from outside AI labs and the tech sector, 10% of the Fortune 500 are now customers, and 70% of new cloud customers are also users of its software platform Forge. These customers are smaller and more diversified, which improves revenue resilience, but they cannot support the scale of the USD 132.5 billion backlog.

## Cycle position: deployment phase, not liquidation phase

Three numbers determine where we are in the cycle: price, inventory, financing. Prices are still rising (July +25%, quarter-end +10%, H100 up 30% to 50% quarter on quarter), inventory is zero (sold out through 2027), and financing is tightening (unsecured bond yields above 15%, CDS around 1,000 basis points). Of the three signals, two point to boom and one to tightening.

This is the classic state of the build-out phase: real demand, supply bottlenecks, tight capital. Telecom fiber in 1999 looked like this, and so did railways in the 1850s. The real top signal is prices starting to fall, not financing getting more expensive. So the peak for this industry is not today, and it will not arrive just because the stock has fallen 59.7%.

For CoreWeave, the cycle position determines its fate: financing costs in the build-out phase decide who survives to the liquidation phase. Its weighted debt cost is 7.9%, its S&P rating is B+, and it runs on rolling DDTLs and prepayments. That structure works in the build-out phase and will look ugly in the liquidation phase. This is also why it scores 27 across the six gates, with only 3 points each on the fifth and sixth gates.

## The arithmetic of one chain: a 67.7% gross margin, so why is ROE -64.0%?

Putting the gross margins along this chain side by side yields a counterintuitive conclusion: CoreWeave's gross margin of 67.7% is higher than Oracle's 58.7%, yet its ROE is -64.0% versus Oracle's 31.6%. The difference is not in gross profit but in the two layers below it. The first is depreciation: its gross profit already deducts power, racks and labor, but six-year GPU depreciation and data center construction all show up in capex of USD 27.62 billion a year. The second is interest: USD 66.22 billion of debt at a 7.9% weighted cost means roughly USD 5.2 billion of cash interest a year, of which about half is capitalized on the books, leaving roughly USD 2.6 billion.

A high gross margin means it sells dear; a negative ROE means it buys too dear. The positions that actually make money on this chain are the two that "sell dear while spending little to buy" — upstream NVIDIA and Micron. The leasing segment sells dear, but it borrows to buy and amortizes over six years, earning the time spread, not the rent spread.

## Sources

- CoreWeave Q3 2026 earnings report and results release (2026/11/10)
- CoreWeave Q3 2026 Earnings Call Transcript (November 10, 2026)
- Reuters"CoreWeave's AI contracts and the lenders financing its build-out" (2026/10/15) 
- Boardroom Alpha"Who is steering CoreWeave through the selloff, and their record so far" (2026/10/19) 
- The company's USD 4.3 billion investment-grade delayed-draw term loan announced during the week of December 14, and the share price falling below its USD 40 issue price (December 2026)
- Nasdaq 100 Index annual reconstitution results: CoreWeave formally removed on 2026/12/21 (December 2026)
- stockanalysis.com CRWV statistics page and quarterly financial table (as of the December 23, 2026 close)
- CoreWeave FY2025 annual report and March 2025 prospectus: customer concentration and share capital structure basis
