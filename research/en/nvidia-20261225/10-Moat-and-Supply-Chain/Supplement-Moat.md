# NVIDIA（NVDA）— Moat Supplement

- Research date：2026/12/25
- Price：140.81 USD
- Market cap：Approximately USD 3.39 trillion (24.06 billion shares)

## Notes

The moat score is the report's own assessment, not company disclosure. NVIDIA data comes from the FY2027Q3 earnings release and 10-Q. Competitor information is drawn from public sources without dual-source verification and is used only for structural comparison.

## Moat scorecard, item by item (out of 10)

| Moat | Rating | Based on | Trend |
|---|---|---|---|
| Brand and pricing power | 9 | Gross margin 74.8%; customers care about "it runs" rather than specs | Stable |
| Switching costs | 9 | Legacy CUDA code and tuning expertise: switching platforms means rewriting the training stack | Stable with a slight strengthening bias |
| Network effects | 8 | Developer ecosystem and libraries: the more people use them, the harder they are to leave | Stable |
| Cost and scale | 8 | System-level procurement dilutes costs, but HBM and CoWoS price increases will erode margins | Slightly under pressure |
| Technology and systems | 9 | NVLink, rack-scale delivery, and Vera Rubin are all in full production | Strong |
| Licences and policy | 3 | Export controls are a negative asset; China's market is being carved up by policy | Deterioration |

> The rating reflects this report's assessment, based on the FY2027Q3 results, the 10-Q and public industry information.

## Competitor comparison

| Competitor | Flagship product | Key customers | Weakness | Threat |
|---|---|---|---|---|
| AMD | Instinct MI series | Cloud providers, sovereign AI, select enterprises | Weak software ecosystem and system integration capabilities | Medium to short term |
| Broadcom | Custom AI ASICs and switch chips | In-house chip customers such as Google, Meta and ByteDance | Does not control the training software stack | High, long-term |
| Google TPU | In-house TPU clusters | Google internal and external cloud tenants | Serves only its own operations and a small number of customers | High, medium-to-long term |
| Amazon Trainium | In-house training and inference chips | AWS internal | Closed ecosystem, high migration barriers | Medium to long term |
| Huawei Ascend | Ascend series | China government and enterprise, and telecom operators | Advanced-node access is constrained; the ecosystem is catching up | Mid-sized, regional |

> Product and customer information is based on public sources. Threat ratings reflect this report's judgment.

## Industry chain position (1): The upstream bottleneck is capacity, not technology

Nvidia does not manufacture its own chips. Its chips are fabricated by TSMC, advanced packaging runs through CoWoS, and memory comes from SK hynix, Micron and Samsung in the form of HBM. Of these three, HBM and CoWoS are the hardest to scale. On December 17, Micron said its 2027 HBM capacity is fully sold out, with both price and volume already fixed, and that the HBM market TAM will approach USD 200 billion in 2027, roughly tripling year on year. TSMC's CoWoS capacity has been the bottleneck across the entire chain since 2025.

This position gives Nvidia priority in capacity allocation, because it is the largest customer and because it is willing to trade committed investment for capacity. The cost is that its cost base is not under its own control. The portion of HBM price increases will flow into its cost of goods sold in 2027. Whether it can pass those increases on to cloud providers will determine how many more quarters its 74.8% gross margin can hold. This is the single line to watch most closely in 2027.

## Industry chain position (2): the downstream bottleneck is budget, not demand

NVIDIA's customers fall into three tiers: hyperscale cloud providers, neoclouds and sovereign AI, and enterprise and edge. Tier one's money comes from advertising, subscriptions and cloud revenue, and is the most stable. Tier two's money comes from financing, and is the least stable. Tier three's money comes from project budgets, and is the most fragmented. The 10-Q discloses that two customers account for 35% of the 81 billion in receivables, showing that customer concentration is high enough to shift quarterly cadence.

Changes in downstream budgets feed through to NVIDIA's revenue extremely quickly, because of its long delivery cycles and orders placed well in advance. This is also why its share price is acutely sensitive to capex guidance: a single remark on December 17 about exports to China was enough to lift the stock 11.8% in a day, but what can truly move it is the four major cloud providers' budget figures for the coming year.

## Moat by moat: why the system is harder to copy than the chip

Copying a single GPU is not hard; aligning the specs is enough. Copying a whole system is hard: 72 GPUs linked into one domain via NVLink, with the supporting switch chips, optical modules, power supplies, cooling, firmware and scheduling software all running together, while ensuring weeks of training without interruption. What the customer buys is not a component but an engineering result that does not fail. That is the real source of switching costs.

Software is the second layer. The libraries, operators, tuning expertise and talent accumulated on CUDA carry migration costs higher than the one-off procurement cost. Network effects operate at this layer too: the more users, the more complete the libraries; the more complete the libraries, the more users. Together these two layers form a 9-point moat. The only item scoring 3 points is policy: export controls have turned the China market into a policy variable, which competition cannot resolve.

## The most dangerous competitor: Broadcom is not selling chips, it is selling an alternative path

AMD is a product competitor: its MI series matches on compute and memory specifications, and customers use it to push for lower prices. But its ecosystem and system integration lag by some distance, so it cannot take training orders in the near term. Broadcom is a business-model competitor: it helps customers build their own ASICs, letting them avoid Nvidia's gross margin while Broadcom collects design and manufacturing fees. Google's TPU and Amazon's Trainium both follow this path. Once inference-side model architectures converge, the cost-performance advantage of ASICs will only grow.

Why it is more dangerous than AMD: AMD is taking a slice of the same cake, while Broadcom is changing how the cake is made. Once the mainstay of inference compute shifts from general-purpose GPUs to custom ASICs, Nvidia's 74.8% gross margin will come under pressure, because pricing power over ASICs sits with the customer. The December 21 space-compute partnership with SpaceX and the "rent-only, no-sale" model are both, in essence, a search for new demand not priced by the cloud providers. If this path works, Broadcom's threat will be diluted.

## The flip side of the moat: three areas that are weakening

The first point of weakening is the source of gross margin. Part of the 74.8% comes from tight supply: both HBM and CoWoS are in short supply, and whoever has the goods sets the price. Once upstream capacity is released, this portion will fall back. The second is customer structure. Two customers account for 35% of receivables, a concentration high enough that customers can negotiate terms, and in-house ASIC is the result of that negotiation.

So the accurate description of the moat is nine out of ten, not ten: software and systems are close to full marks, while hardware and policy are two items losing points. This score is lower than the ten in 2024, not because competitors suddenly became stronger, but because the company itself has reached a position where it is being bargained down by both upstream and downstream at the same time.

The third is policy. The license item scores only 3 points, because export controls are not a moat but a ceiling: what they limit is the addressable market, not the intensity of competition. With the three combined, the overall moat score falls from 10 to 9. Not because it has narrowed, but because it has become more complex: the software layer is still being reinforced, while the hardware layer is starting to be squeezed from both ends by customers and upstream suppliers.

So the accurate description of the moat is nine out of ten, not ten: software and systems are close to full marks, while hardware and policy are two items losing points. This score is lower than the ten in 2024, not because competitors suddenly became stronger, but because the company itself has reached a position where it is being bargained down by both upstream and downstream at the same time.

## Sources

- NVIDIA FY2027 third-quarter results and press release (quarter ended October 25, 2026), November 17, 2026
- NVIDIA 10-Q (quarter ended October 25, 2026), filed December 9, 2026
- NVIDIA 8-K (10-Q delay announcement), December 4, 2026
- Written testimony of Jensen Huang to the US House Permanent Select Committee on Intelligence, December 10, 2026
- Jensen Huang's year-end letter (Vera Rubin in full production, SpaceX space computing platform), December 21, 2026
- Public market data (December 23 close of USD 140.81, market cap, PE, PB, PS, EV/EBITDA, ROE), December 23, 2026
- Public reports on export-related statements following the G20 meeting between the Chinese and US heads of state in Miami, December 17, 2026
- Micron Technology FY2027Q1 earnings call (HBM 2027 capacity sold out, TAM approaching USD 200 billion), December 17, 2026
