# Broadcom（AVGO）— Industry Chain Supplement

- Research date：2026/12/13
- Price：350.8 USD
- Market cap：Approximately USD 1.67 trillion (4.76 billion shares)

## Notes

Gross margins are approximate figures from public industry sources; Broadcom and Nvidia use precise values from the working papers. The judgment that memory prices and the HBM shortage will persist comes from public industry reports in 2026. There is no authoritative measure for custom ASIC penetration, so this report gives direction only, not figures. Broadcom AI revenue and share: USD 22.3 billion in Q4, 62.9% of quarterly revenue.

## Value distribution across the AI compute chain

| Segment | Representative companies | Gross margin (approx.) | Bargaining power | Broadcom's position |
|---|---|---|---|---|
| EDA and IP | Synopsys, Cadence, Arm | More than 80% | Very strong; design is inseparable from it | Customer, annual license fee |
| Wafer foundry | TSMC, Samsung | Around 59% | Strong; only two players in advanced processes | One of its largest customers, with priority scheduling for 3nm and CoWoS |
| HBM memory | SK hynix, Samsung, Micron | Around 50% | Strong; supply will still fall short of demand in 2026 | Customers, cost items |
| Chip design (general) | NVIDIA, AMD | 74.9% / around 50% | Very strong, ecosystem lock-in | Competitive dynamics |
| Chip design (custom) | Broadcom, Marvell | 74.15% / around 60% | Strong, high switching costs | Subject of this report |
| Optical modules and interconnect | Zhongji Innolight, Coherent | Around 30% | Amid this, price wars have become the norm | Customer and partner, co-developing optical interconnect |
| Power supply and thermal management | Delta, Vertiv | Around 30% | Mid | Customers |
| Server assembly | Hon Hai, Quanta, Wistron | Around 6% | Weak; pure foundry | Not participating |
| Cloud services | Google, Meta, Amazon, Microsoft | Operating margin around 30% | Very strong; the ultimate buyer | Customers, also the biggest source of risk |

> Gross margins are approximate figures from public industry sources, used for ranking only and not for precise citation. Broadcom and Nvidia are exact figures from the working papers: 74.15% and 74.9%.

## Upstream: TSMC and HBM take the money first

In the cost structure of a custom ASIC, wafers and packaging account for the bulk. A 3nm wafer costs roughly twice as much as a 5nm wafer, and CoWoS advanced packaging capacity will remain tight in 2026. HBM is even tighter: DRAM contract prices rose 60-70% in early 2026, and institutions expect the HBM shortage to persist into 2027.

This means half of Broadcom's gross margin is determined upstream. It does not manufacture itself, so wafer price increases, packaging price increases and HBM price increases all feed into cost, and whether these can be passed on to customers depends on how contracts are written. **Custom ASIC contracts are typically cost-plus or fixed-price; fixed-price contracts suffer most when upstream prices rise, which is part of why gross margin fell from 75.8% to 72.0%.**

The only reliably profitable link upstream is EDA. Synopsys and Cadence sell annual subscriptions to design tools; whether or not the chips sell, the money still comes in. **The most comfortable business in this chain has never been making chips, but selling tools to those who make chips.**

## Midstream: where Broadcom stands

The midstream splits into two categories. One sells general-purpose products — Nvidia's GPUs, AMD's MI series — where customers buy off-the-shelf and compete on performance and price. The other sells customization — Broadcom and Marvell — where customers buy "build it for me," and the competition is over who can deliver on time and whose IP portfolio is more complete.

Broadcom's position in this cell is hard to replace because it possesses four things at once: high-speed SerDes IP, advanced packaging design capability, priority wafer allocation at TSMC, and two decades of accumulated customer relationships.**No more than two companies globally have all four; the other is Marvell, whose scale is a fraction of Broadcom's.**

But the ceiling of this cell is set by the customer. Pricing power for custom chips rests with the customer, because the customer knows roughly what the cost is and knows who else can do it.**So Broadcom's 74% gross margin is not something it sets itself — it is the portion customers are willing to leave after calculating costs. This is the biggest difference between it and Nvidia.**

One more detail illustrates the rules of this chain: Broadcom does not make optical modules, power supplies, or full racks itself — only chips and design services. This is not a lack of capability but a deliberate choice.**The narrower the scope, the higher the margin, because each segment requires its own team, its own inventory, and its own after-sales support. It chooses to take only the fattest slice, leaving the asset-heavy, low-margin work to others.** This "narrowness" is strategy, not limitation.

## Downstream: why customers are willing to pay

The cloud providers' calculation is simple. Buy Nvidia GPUs and the compute cost per kilowatt-hour is fixed, plus you have to queue. Build your own ASIC: a few hundred million USD upfront, volume production in two years, unit cost down 30-50%, and no supply constraint. **Once in-house volume is large enough, the math works — that is the entire rationale for custom ASICs.**

So downstream customers are not paying passively; they are choosing actively. That also means Broadcom's customer relationships are "partnerships" rather than "dependence," and customers' bargaining power is inherently stronger than its own. Of the USD 22.3 billion in AI revenue in fiscal Q4 2026, the vast majority came from a handful of customers — a concentration that stems from its position in the chain, not from operational missteps.

One more downstream shift is worth noting. Cloud providers' in-house teams are expanding, moving from "have Broadcom build it" to "we lead, Broadcom handles the back end" — a division of labor that is gradually shifting. **The speed of that shift determines the speed of Broadcom's gross margin decline, and it is the industry variable to watch most closely over the next three years.**

## Cycle position: third year of the upcycle, not yet at the peak

This AI capex cycle began in 2024; 2026 is its third year. Capex at North America's four largest cloud providers is still being revised upward, and Nvidia's FY2027Q3 revenue of USD 115.8 billion, up 103% year on year, shows no sign of demand decelerating. The memory super-cycle is running in parallel, with DRAM and NAND prices rising through 2026.

Custom ASIC sits earlier in this cycle. Penetration is still early-stage: most AI compute today is still general-purpose GPU, and there is no authoritative figure for custom chip share, but the direction is clear — every large customer wants a chip of its own.**Early-stage penetration plus rising demand is the most comfortable combination, and it is why the market is willing to pay 37.7x.**

The risk lies in the next phase of the cycle. Semiconductors do not have soft landings, only hard landings and slow landings. When cloud capex growth falls from 50% to 10%, custom ASIC orders will be cut first, because such spending is deferrable, whereas GPUs are spot purchases that must be made.**This asymmetry should command a valuation discount; the market is currently paying a premium.**

## Sources

- Broadcom FY2026 Fourth-Quarter Earnings Release and Business Update (published after the US market close on December 9, 2026)
- Broadcom FY2026Q4 earnings call, Hock Tan's remarks on customer demand exceeding supply capacity (2026/12/09)
- Share price vs 52-week range: daily close December 11, 2026 (USD 350.80, +8.72%, range 291.53 to 481.57)
- Market cap and share count: USD 1.67 trillion ÷ 350.80 = 4.76 billion shares (reverse calculation)
- PE and forward PE: market terminal data as of 2026/12/11 (37.68 / 17.76)
- Quarterly financial data: revenue USD 19,311 / 22,187 / 29,591 / 35,442 million (FY2026Q1 to Q4)
- NVIDIA comparison data: same-batch source document (December 11, 2026 close of USD 127.53, market cap USD 3.07 trillion, PE 13.7x)
- Industry and customer background: public reports (VMware acquisition in November 2023, custom ASIC customer list)
