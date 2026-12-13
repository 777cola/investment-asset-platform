# Broadcom（AVGO）— Moat Supplement

- Research date：2026/12/13
- Price：350.8 USD
- Market cap：Approximately USD 1.67 trillion (4.76 billion shares)

## Notes

The scoring is proprietary to this report. Precise data: gross margin 74.15%, AI revenue USD 22.3 billion accounting for 62.9% of the quarter, revenue USD 106.531 billion. NVIDIA comparables are drawn from the same batch of working papers (2026/12/11): market cap USD 3.07 trillion, PE 13.7x, gross margin 74.92%. Competitor scale and share are order-of-magnitude descriptions from public sources, not precise figures.

## Moat scorecard, item by item (out of 10)

| Dimension | Rating | Based on | Trend |
|---|---|---|---|
| Switching costs | 9/10 | A 3nm ASIC takes 18 to 24 months from definition to mass production; changing personnel midway means redoing verification, and hundreds of millions of dollars in tape-out costs go down the drain. | Stable |
| IP and process | 8/10 | High-speed SerDes self-developed generation by generation from 112G to 224G; only two companies possess advanced packaging design capability | Widening |
| Scale | 8/10 | Annual revenue of USD 106.5 billion; R&D amortized across individual projects runs lower than competitors; TSMC holds priority in wafer scheduling | Widening |
| Cost | 7/10 | No fabs, light capex, but it must absorb part of the upstream price increases itself | Narrowing |
| Brand | 6/10 | Customers buy capability and delivery times, not brand names; the Broadcom name carries little weight in procurement decisions. | Stable |
| Network effects | 4/10 | No developer ecosystem, no CUDA-style flywheel where the more it is used the stronger it gets, and customers do not reinforce one another | Stable |
| Comprehensive | 7.0/10 | One very strong moat (switching costs), three moderate, one weak (network effects) | — |

> The score is proprietary to this report. Trend assessment: AI revenue share rose from the low thirties percent to 62.9%, scale effects are strengthening, but gross margin fell from 75.8% to 72.0%, and the cost side is weakening.

## Competitive landscape (2026/12)

| Company | Positioning | Relationship with Broadcom | Advantages | Disadvantage |
|---|---|---|---|---|
| NVIDIA NVDA | General-purpose GPU plus rack-level system | The biggest competitor, and an alternative beyond being the biggest customer | Ecosystem CUDA, performance lead, full-rack delivery | Valuation has been pushed down to 13.7x; the market has governance concerns |
| Marvell MRVL | Custom ASIC second supplier | Direct competition, main force in winning orders | Flexible on pricing and willing to take on small projects | Small scale, narrower IP coverage than Broadcom, limited advanced packaging experience |
| AMD | General-purpose GPU challenger | Indirect competition | Value-for-money positioning; used when customers want to push down Nvidia's price | Weak software ecosystem, limited customization capability |
| Arista | Ethernet switches | A competitor at the network layer and also a customer of Broadcom's chips | Strong hardware and software integration | Chip supply depends on Broadcom, and Broadcom holds the pricing power |
| HiSilicon | China's homegrown solution | China market substitute | Localization and policy support | Leading-edge process access is restricted; overseas clients cannot obtain it |

> Except for Nvidia, competitor scale and financials are order-of-magnitude descriptions based on public information, not precise figures. Nvidia data are drawn from the same batch of working papers: market cap USD 3.07 trillion, PE 13.7x, gross margin 74.9%.

## Position in the value chain: it belongs to neither end, yet neither end can bypass it

Looking upstream, Broadcom is a major TSMC customer, dependent on allocation for 3nm capacity and CoWoS packaging. Looking downstream, it supplies cloud companies like Google and Meta, with chips branded under the customers' names. It owns neither fabs nor end customers. **What it owns is the middle segment: the ability to translate demand into silicon.**

The value of this segment shows in the 74.15% gross margin. Upstream foundry sits at 59%, downstream cloud operators run margins around 30%, and the middle design link takes 74%. **The smile curve is inverted here: the middle is fattest, the two ends next, and assembly at the very bottom takes just 6%.**

But the stability of this position hinges on one thing: whether customers can do this segment themselves. If they can, Broadcom retreats to being a "back-end service provider"; if they cannot, it keeps taking 74%. Today customers still cannot handle the hardest SerDes and packaging, so this segment retains its moat.

## Moat scorecard: one full marks, one blank

Switching costs: 9 points, no explanation needed. A customer who wants to move its next-generation chip to Marvell must rerun the entire cycle — definition, verification, tape-out, yield ramp — at a cost of 18 to 24 months and several hundred million dollars. **In the AI race, 18 months late means you are out, so customers do not dare switch. This is Broadcom's hardest moat.**

IP and process: 8 points. High-speed SerDes is a scarce resource in this chain; every generation from 112G to 224G must be redesigned and reverified, and Broadcom has done it for twenty years. Advanced packaging design capability is also scarce — few teams worldwide can deliver 2.5D and 3D packaging solutions. **Together these two form a barrier that money cannot buy.**

Brand: 6 points. Network effects: 4 points. These two score low not because of shortcomings but because of the nature of the business. Custom chips have no consumer brand and no developer ecosystem; customers gain nothing from "using Broadcom" — they choose it because "using Broadcom means on-time delivery." **So its moat cannot be defended by reputation; it can only be defended by getting the hardest parts right, generation after generation.**

Adding up the five items reveals a moat that is "deep vertically, narrow horizontally." Deep vertically means that once a customer chooses it, it will not switch for the next three product generations. Narrow horizontally means it cannot hold all of a customer's needs; customers always reserve part of the business for a second source as backup. **A deep but narrow moat should not command a platform-company multiple in valuation, and the market currently does not make that distinction.**

## Competitors: Marvell competes on price, Nvidia competes on architecture

Marvell is the only company that can go head-to-head with Broadcom on custom ASIC. Its playbook is to take the small projects Broadcom won't touch, buy its way in with lower quotes, and raise prices once the customer grows. It has walked this road for five years and its scale is still a fraction of Broadcom's. **The reason is that custom chips are not a contest of quotes but of "getting it right the first time" — customers dare not hand their flagship products to a team that has never built a 3nm large chip.**

Nvidia's threat operates on another level. It does not chase Broadcom's custom orders; it attacks the decision of whether customers should build in-house at all. When Nvidia's rack-level solutions are good enough, cheap enough and fast enough, customers' incentive to build their own declines. **So every Nvidia price cut and every architecture upgrade removes one more potential customer from Broadcom.**

Network equipment makers like Arista look like competitors but are more like customers. Its switches carry Broadcom switching chips, so when Broadcom raises prices it has to follow. **The real competition in this chain happens in only two places: who can build the next-generation SerDes, and who can secure TSMC capacity.**

## The most dangerous rival: the client's procurement department

Marvell needs a technical breakthrough to win orders away; the customer's procurement department only needs to make one decision. Custom chips have a particular characteristic: the cost of splitting orders is not low for the customer, but it is not so high that it cannot be done, especially once the customer has been through one generation of product and knows the process.

Once order-splitting happens, the impact is not the loss of one customer but a structural downward shift in gross margin. Today 74.15%, after splitting 68%, the next generation 62%. **This process will not be announced; it will surface at some earnings call in the form of "changes in the competitive environment," and by then the stock price will have already finished reacting.**

So the metrics to watch are not "how many orders Marvell has won" but "the size of the customer's in-house team" and "whether Broadcom's AI revenue customer concentration is declining." **A decline in concentration sounds like good news but is actually bad news: it means a single large customer is no longer exclusive.** Both metrics can be pieced together from public reports and job postings; there is no need to wait for earnings.

## Sources

- Broadcom FY2026 Fourth-Quarter Earnings Release and Business Update (published after the US market close on December 9, 2026)
- Broadcom FY2026Q4 earnings call, Hock Tan's remarks on customer demand exceeding supply capacity (2026/12/09)
- Share price vs 52-week range: daily close December 11, 2026 (USD 350.80, +8.72%, range 291.53 to 481.57)
- Market cap and share count: USD 1.67 trillion ÷ 350.80 = 4.76 billion shares (reverse calculation)
- PE and forward PE: market terminal data as of 2026/12/11 (37.68 / 17.76)
- Quarterly financial data: revenue USD 19,311 / 22,187 / 29,591 / 35,442 million (FY2026Q1 to Q4)
- NVIDIA comparison data: same-batch source document (December 11, 2026 close of USD 127.53, market cap USD 3.07 trillion, PE 13.7x)
- Industry and customer background: public reports (VMware acquisition in November 2023, custom ASIC customer list)
