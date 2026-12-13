# Oracle（ORCL）— Moat Supplement

- Research date：2026/12/13
- Price：97.18 USD
- Market cap：Approximately USD 302.98 billion (3.12 billion shares)

## Notes

Weighted score = 8×0.15 + 4×0.25 + 5×0.15 + 9×0.35 + 6×0.10 = 6.35, rounded to 6.4. The weights are set by this report; the logic is that switching costs have the greatest impact on long-term cash flow, cost advantages have the greatest impact on pricing power in the cloud business, and brand plays a relatively small role in B2B software. The competitor comparison is a qualitative judgment.

## Moat scorecard, item by item (10-point scale)

| Dimension | Rating | Based on | Trend |
|---|---|---|---|
| Brand | 8/10 | The byword for enterprise databases, the default choice on every CIO's procurement list | Stable |
| Cost | 4/10 | OCI's unit cost is higher than AWS's; its scale disadvantage cannot be fixed in the short term | Cut |
| Network effects | 5/10 | Databases have a DBA ecosystem and talent pool; OCI does not | Stable |
| Switching costs | 9/10 | Switching core system vendors takes two years, and errors bring liability | Stable |
| Licence / qualification | 6/10 | Compliance credentials with government and financial clients are a threshold, not a moat | Stable |
| Weighted | 6.4/10 | Switching cost carries the highest weight, cost the lowest | Cut |

> Weighted by brand 15%, cost 25%, network 15%, switching 35%, licence 10%: 8×0.15+4×0.25+5×0.15+9×0.35+6×0.10=6.35.

## Competitive landscape comparison

| Competitor | Main battlefield | Advantages over Oracle | Disadvantage relative to Oracle |
|---|---|---|---|
| AWS | Cloud infrastructure + database | Largest scale, lowest unit cost, complete RDS ecosystem | Limited experience with core enterprise systems; weak migration services |
| Microsoft Azure | Cloud + enterprise software | Enterprise customer overlap is highest, with Office and Azure bundled | High database migration costs; customers fear lock-in |
| Google Cloud | Cloud + data analytics | Strong technology and a solid AI toolchain | Corporate sales weak, share small |
| SAP | Enterprise applications + databases | ERP customer base is large | Cloud infrastructure is all but absent |
| MongoDB | Document database | Developer-friendly, cloud-native | Cannot access the core accounting system |
| Open-source PostgreSQL | Relational database | Free, supported by all cloud providers | Weak enterprise-grade support and compliance |

> The comparison is a qualitative judgment and does not include share figures.

## Two segments of the supply chain: upstream constrained, downstream squeezed

The first segment is the procurement side. To build an AI cluster, Oracle must buy GPUs from Nvidia, HBM from memory makers, transformers from power-equipment suppliers, and construction services from engineering firms. Across these four links, GPUs and HBM are seller's markets where allocation schedules decide everything. If Oracle cannot secure the cards, the campus sits empty while depreciation keeps accruing. This is its most vulnerable point, because capacity is not in its own hands.

The second segment is the sales side. OCI's customers are model companies and compute renters, a customer base highly sensitive to price because compute accounts for the bulk of their cost structure. For the same GPU hour, AWS quotes USD 3 and OCI quotes USD 2.5, and the customer leaves. This is not something brand loyalty can solve. **So OCI's moat is not "customers cannot leave me" but "I am cheaper than the others" — and cheapness can be replicated.**

## Moat anatomy: deep in databases, shallow in cloud

The database moat is real. Replacing a core accounting system takes two years, and any error along the way costs people their jobs — a CIO will not take that risk to save 20% on cost. So support fees hold above 20% year after year; customers complain, but they keep paying. That barrier has stood for forty years, and open source has not breached it either, because what enterprises want is "someone accountable when things go wrong."

OCI has no moat of comparable strength. It competes on power, land, GPUs and delivery speed — all four can be bought with money. Customers sign three- to five-year contracts, and the lock-in lasts only as long as the contract; the moment it expires, the lock-in drops to zero. **So OCI's moat width equals the remaining contract term, not technology or brand.**

This structure determines one thing. The company's value equals the database's installed-base cash flow, plus the present value of OCI contracts, minus OCI capex and debt. The first two are visible, and the latter two are in the financials; the assumption in between — whether contracts renew on expiry — is what really drives the valuation.

## The most dangerous rival: Microsoft, not AWS

Most would say AWS is the most dangerous competitor because it has the largest scale. I say Microsoft. The reason is customer overlap. Oracle's database customers are banks, telecoms, governments and large enterprises. Microsoft's customers are the same group, and Microsoft is already in their server rooms running Windows, Office and Active Directory.

Microsoft's play is bundling. Azure plus SQL Server plus Fabric, quoted as one package, is hard for a CIO to turn down. Oracle can only win them back by cutting prices or committing to migration services, both of which hurt gross margin.**AWS goes after new customers; Microsoft goes after the installed base, and the latter is more lethal to Oracle.**

The second competitor is open-source PostgreSQL. It does not attack the high end; it attacks the mid-to-low end. A mid-sized enterprise that used to buy Oracle Standard Edition now runs PostgreSQL on the cloud and saves several hundred thousand dollars a year. Oracle cannot defend this segment and does not intend to, because margins are too thin. But share will erode slowly, and ten years out that becomes a problem.

## Supply chain: three single points of failure

Three single points of failure on the supply-chain side deserve separate mention. The first is GPU supply: allocation is controlled by Nvidia, and without cards the campus is an empty shell while depreciation still runs. The second is power interconnection: grid-connection queues run three to five years, and securing land does not mean securing electricity. The third is transformer lead times, starting at two years amid tight global capacity. Any delay in these three links pushes revenue recognition back, while interest will not wait.

The three risks differ in nature. GPU supply can be locked down through prepayment and long-term contracts — fundamentally a matter of money. Power interconnection is a matter of approvals and local relationships, which money cannot solve. Transformers are a matter of global capacity, which no one can solve. **So the real bottleneck is power, not chips.** This has become increasingly clear in 2026, and the market has begun to assign a premium to "companies with power."

## A test: how customers react to price increases

There is another way to test a moat: how customers react to a price increase. Raise database prices 5% and customers will complain, negotiate, and in the end mostly still pay, because the cost of migrating exceeds the cost of the increase. Raise OCI prices 5% and customers will come to the table the next day with an AWS quote, because migrating means nothing more than redeploying.**Within the same company, pricing power differs by an order of magnitude between the two businesses.**

This test also gauges the future. If OCI one day dares to raise prices at contract renewal and customers still renew, the moat will have been genuinely dug. Until then, OCI is simply a business trading capex for market share.

## Price versus valuation

A moat score of 6.4 corresponds to a valuation of 15.2x PE, USD 97.18. That multiple is neither high nor low; it is exactly where a company with real assets but unprofitable incremental growth belongs. If the market ever pays 20x, it will be because OCI's moat has risen from 4 to 7, not because the stock has fallen far enough. **The score changes first, the multiple second; the order cannot be reversed.**

## Sources

- Oracle FY2027 Q1 results (reported September 2026): revenue USD 19.345 billion, net income USD 4.679 billion, gross margin 60.0%
- Oracle FY2026 Q2 to Q4 quarterly results: revenue USD 16.058, 17.190 and 19.184 billion
- Quote terminal: December 11, 2026 close USD 97.18, 52-week range USD 94.80 to 248.15, PE 15.24/11.40, market cap USD 302.98 billion
- Company debt and cash balances: public disclosure as of the report date, total debt USD 169.14 billion, cash USD 37.08 billion
- CNBC reports: Wall Street confidence recovers in roughly USD 22 billion infrastructure financing arrangement (2026/12/10)
- Company announcement of September 2025 executive changes: dual-CEO arrangement and Katz moving to executive vice chairman
