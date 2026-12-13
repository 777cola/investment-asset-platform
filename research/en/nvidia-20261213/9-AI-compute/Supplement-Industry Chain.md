# NVIDIA（NVDA）— Industry Chain Supplement

- Research date：2026/12/13
- Price：127.53 USD
- Market cap：Approximately USD 3.07 trillion (24.07 billion shares)

## Notes

Data sources: NVIDIA FY2027Q3 results announcement (2026/11/17), Broadcom FY2026Q4 (2026/12/09), AMD 2026Q3 (2026/11/03), TSMC 2026Q3 (2026/10/15), Oracle FY2027Q1, Micron FY2026Q4, stockanalysis statistics page (2026/12/11). Gross margins are all on a TTM basis.

## Value distribution across the AI compute supply chain (December 2026)

| Segment | Representative companies | Gross margin / value content | Bargaining power |
|---|---|---|---|
| Upstream equipment and materials | ASML, Applied Materials, Shin-Etsu | Approximately 50% order of magnitude (not individually sourced) | Very high: lithography and silicon wafers are irreplaceable |
| Upstream wafer foundry | TSMC | 65.9% | High: exclusive on advanced nodes and CoWoS |
| Upstream memory | Micron, SK hynix, Samsung | Micron 80.7% | Very high: HBM supply falls short of demand |
| Midstream AI chips and systems | NVIDIA | 74.8% | High: CUDA and rack-level systems |
| Midstream custom ASIC | Broadcom, Marvell | Broadcom 74.2% | Mid-to-high-end: tied to hyperscale cloud |
| Downstream cloud and computing power services | Microsoft, Amazon, Oracle, CoreWeave | Oracle 64.0% | Growth bought with capex |
| Downstream models and applications | OpenAI, Anthropic and others | Not disclosed | Low: most still loss-making |

> Gross margins use the TTM basis from stockanalysis's statistics page (2026/12/11). ASML and model companies were not individually sourced; only ranges are given or marked as undisclosed, to avoid mixing with same-basis data.

## Upstream: two physical bottlenecks, each harder than the last

The first bottleneck is advanced process nodes and advanced packaging. TSMC's gross margin is 65.9%, and every high-end AI chip in the world has to pass through it. CoWoS capacity has been the ceiling on all AI chip shipments over the past three years; whoever locks up more capacity can deliver.

The second bottleneck is HBM. Micron's gross margin is 80.7%, higher than Nvidia's, with SK hynix and Samsung splitting the rest. HBM will be in short supply in 2026, prices are rising all the way, and a batch of long-term agreements locking in price and volume has been signed.

**What these two bottlenecks share is that they cannot be replicated.** Building a 3nm line takes three years and USD 20 billion; building an HBM plant takes two years. Anything money can solve is not a real bottleneck; these two are problems of time and process.

The memory link carries an extra layer of distinctiveness: it sets the physical ceiling for the entire chain. HBM is a stacking process with low yields and slow capacity expansion, and each AI chip requires six to eight HBM dies. In other words, the physical ceiling on compute is set not by logic chips but by memory capacity. Micron's 80.7% gross margin is the pricing outcome of this structure; it earns more than Nvidia because it is the harder bottleneck.

## Midstream: best positioned, hence most eager to move downstream

NVIDIA sits midstream, with a gross margin of 74.8% and an operating margin of 66.9%, the only company in the chain that controls standards across all three layers: chips, networking and racks. Broadcom takes a different path, building custom ASICs for cloud providers, with a gross margin of 74.2%; smaller in scale but growing at close to 100%.

NVIDIA's motive for moving downstream is clear. It cannot enter the two upstream bottlenecks (it builds no fabs and makes no memory), while the money downstream is large (cloud services carry gross margins above 60%), so it has extended into downstream through credit guarantees and cloud service procurement.**This is the natural direction of supply-chain expansion, and also the direction in which risk accumulates.**

Looking upstream, it is in fact already doing upstream work: locking up capacity through USD 279 billion in supply commitments. Locking up capacity is equivalent to planting a flag on someone else's bottleneck.

Networking deserves separate mention. NVLink handles intra-rack interconnect and Spectrum Ethernet handles inter-rack interconnect; revenue from the two combined is not disclosed separately, but it is the glue of the rack-level system. Once a customer buys GPUs, it needs to pair them with its networking, and once the networking is in place, switching back to general-purpose Ethernet is difficult.**This is a classic cross-subsidy moat: one leg stands firm and the other leg sells alongside it.**

## Downstream: who is paying, who is borrowing

The downstream splits into two layers. The first is hyperscale cloud: Microsoft, Amazon, Google, Meta, plus Oracle. Oracle's gross margin is 64.0%, making it the most financially stressed player in this layer, with USD 169.1 billion of debt and negative free cash flow. It is the most aggressive buyer in this AI infrastructure cycle and also its most fragile link.

The second layer is model companies and AI clouds. New clouds like CoreWeave buy chips through project finance, while model companies burn compute funded by fundraising. This layer has no stable cash flow; its ability to pay depends on the financing window.

**The difference between these two downstream layers: the first buys chips with profits, the second buys chips with debt.** When demand is rising, you cannot tell them apart; when demand turns down, it is obvious at a glance.

A third layer is now emerging: sovereign compute. The Middle East, Japan, Europe and Southeast Asia are all building their own national-level compute centers, with governments or sovereign funds as payers. Their credit is better than corporates', but decision cycles are long, unit prices are low, and political conditions attach. Revenue recognition timing in this layer is the hardest to forecast, and it most easily turns into accounts receivable on the financial statements.

## Cycle position: year three, the most expensive year

Counting from 2023, this cycle has run three years. Year one bought training cards, year two bought inference cards, year three buys racks, power and land. Growth held near 100% throughout, indicating the market has not yet entered replacement of existing stock.

Three observation points gauge where the cycle sits. Memory pricing: Micron's 80.7% gross margin is a textbook top-of-cycle reading. Cloud capex as a share of operating cash flow: currently at a high. Second-hand GPU rental rates: no public data, so this one is missing.

**Two of the three are already in top territory. That does not mean an imminent turn, it means less room to rise than to fall.** The implication for the share price is more direct than for earnings.

One structural judgment to add. This AI buildout differs from fiber in 2000: laid fiber had no demand once finished, whereas installed compute can still be consumed, because inference demand is continuous. That is why I do not see this as a pure bubble. But what it shares with 2000 is that the companies that built too fast will die first, no matter how large eventual demand turns out to be.

## Sources

- NVIDIA FY2027 Q3 results announcement (2026/11/17): revenue USD 115.844 billion, net profit USD 65.287 billion, data center USD 107.6 billion
- NVIDIA 10-Q delayed filing announcement (2026/12/04): board investigation and export-control review, among other matters, remain incomplete
- NVIDIA FY2027 Q2 10-Q: supply and capacity commitments USD 279 billion, credit guarantee cap USD 108.5 billion, cloud service purchase commitments USD 36 billion
- stockanalysis NVIDIA quarterly financial statements and statistics page (2026/12/11): PE 13.70, forward 8.83, gross margin 74.92%, net margin 62.54%, ROE 117.36%, Beta 2.32
- Daily close vs 52-week range (2025/12/13 to 2026/12/11): USD 127.53, range USD 125.53 to USD 239.24, 52-week -30.61%
- Media interpretation of the 10-Q figures (early December 2026): cloud service agreements plus data center leases not yet commenced total about USD 102 billion, which the company has not recognized
