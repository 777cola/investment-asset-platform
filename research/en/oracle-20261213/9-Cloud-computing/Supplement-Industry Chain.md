# Oracle（ORCL）— Industry Chain Supplement

- Research date：2026/12/13
- Price：97.18 USD
- Market cap：Approximately USD 302.98 billion (3.12 billion shares)

## Notes

The gross margin ranges are industry-level estimates drawn from rough ranges in public filings available before the report date, not precise statistics. Chain segments are classified by the flow of AI data center investment. Oracle's business attribution follows the three business segments disclosed by the company; segment revenue amounts have not yet been disclosed.

## Value distribution across the AI infrastructure chain

| Segment | Representative companies | Gross margin magnitude | Bargaining power | Is Oracle in the room? |
|---|---|---|---|---|
| GPU / ASIC | NVIDIA, AMD, Broadcom, in-house chips from major tech companies | 60% to 75% | Very strong; capacity determines allocation | No, it is the buy side |
| HBM / Memory | SK hynix, Samsung, Micron | 35% to 55% | Strong; demand exceeds supply | No |
| Optical modules / networking | Zhongji Innolight, Coherent, Arista | 25% to 40% | Moderately strong | No |
| Server ODM | Hon Hai, Dell, Supermicro | 5% to 12% | Weak | No, it is the buy side |
| Power equipment / transformers | Schneider, Eaton, Hitachi Energy | 25% to 35% | Strong, long lead times | No, it is the buy side |
| Data center construction | Engineering contractors such as Bechtel, REITs | 10% to 20% | Mid | Partially self-built |
| Cloud infrastructure | AWS, Azure, Google Cloud, OCI, CoreWeave | 30% to 45% | Scale determines cost | Yes, the core battleground |
| Database / middleware | Oracle, SAP, Microsoft | 65% to 80% | Very strong; high switching costs | Yes, cash cow |
| Model / Application | OpenAI, Anthropic, enterprise software | Highly divergent | Look at the products | No, it is the customer |

> Gross margins sit in an industry-level range, not a precise figure for any single company. Oracle's presence is judged by business attribution, not by legal entity.

## Upstream: this is where the money is, and Oracle is the buyer

At the very top of the chain are GPUs and HBM. Nvidia's gross margin is 60% to 75%, and SK hynix's HBM gross margin is around 50%; these two capture more than half of the incremental value in AI infrastructure. The reason is scarce supply: allocation is determined by capacity scheduling, and buyers have no bargaining power.

Oracle is a pure buyer at this position. To build OCI's AI clusters, it must secure chips on Nvidia's schedule, buy HBM at market prices, and wait for transformers according to delivery timelines.**It cannot pass costs downstream, because downstream customers compare prices by the hour.** This squeeze at both ends is why OCI's gross margin cannot rise.

A little further down are optical modules and network equipment, with gross margins of 25% to 40% and moderately strong bargaining power. Oracle is also a buyer at this layer, but the amount accounts for a small share, so the impact is limited.

## Midstream: Oracle's position, the segment with the largest investment

The midstream is cloud infrastructure, and it is the most capital-intensive segment of this chain. Building a gigawatt-scale campus costs on the order of USD 10 billion, takes two to three years to construct, and revenue is recognized over five to ten years under contract. The defining feature of this segment: spend first, collect later, and bridge the gap with financing.

Participants fall into two groups. One is AWS, Azure and Google Cloud, which build with their own cash flow, at large scale and low unit cost. The other is OCI and CoreWeave, which build with contract financing, at small scale and high unit cost. **Both groups bid into the same market, and the former's cost line is 70% of the latter's — that is the basis for a price war.**

What sets Oracle apart is that it also has a high-margin database business upstream. That business contributes several tens of billions in cash flow a year, which is used to subsidize OCI. This is its strength and also its risk, because the subsidy money is not unlimited, while OCI's capex is.

## Downstream: customers are shifting from enterprises to laboratories

Traditional cloud computing serves enterprises: demand is stable, payment is on time, and contracts are signed annually. AI cloud serves model companies and compute renters: demand is explosive, payment depends on financing, and contracts run three to five years.

This shift is a double-edged sword for Oracle. The upside is large orders — a single contract runs into the billions, and the revenue curve is steep. The downside is high concentration: if one customer runs into trouble, the entire curve breaks. **Traditional enterprise customers do not vanish overnight; AI labs do.**

Further downstream are models and applications, a layer with sharply divergent gross margins. Companies like OpenAI are still loss-making and survive on financing. The cash flow of the entire chain must ultimately be repaid by revenue at this layer. If this layer does not make money, all the investment above it hangs in the air.

## Cycle position: mid-to-late stage of the construction peak

Based on the experience of three infrastructure cycles — rail, power grid and fiber — the current phase equates to the middle-to-late stage of track laying. The hallmarks: absolute capex is still rising, growth is starting to slow, financing conditions are turning from loose to selective, and balance sheets among participants are beginning to diverge.

Market performance at this stage follows a pattern. Leaders fall first, because expectations are the most fully priced. Second-tier names fall later, because orders are still coming in. Once the signal that capex has peaked is clear, the whole sector falls together, and then the names with strong cash flow rebound first. **Oracle now sits in the squeeze zone of "orders still coming in, financing getting more expensive."**

How long this squeeze zone lasts depends on two variables. First, when AI application revenue picks up; second, when interest rates head lower. The former sets the demand ceiling, the latter sets the cost of financing. Neither is in Oracle's hands.

## Addendum: how the money is split along one chain

Roughly tallying the money along one chain helps frame this. A gigawatt-scale AI campus carries total investment of about USD 30 to 40 billion (rough industry estimate), of which GPUs and networking account for more than half, power and civil works 30%, and servers and storage 20%. That money is paid upstream in one lump, while revenue is recouped slowly over five to ten years of compute rental.**What upstream takes away is cash; what midstream receives is a long-term contract — two entirely different degrees of certainty.**

This also explains why Nvidia can command a P/E above 30x while businesses like OCI get only a mid-teens multiple. The market is not refusing to price growth; it is refusing to price growth that requires paying cash first and collecting later.**The direction of cash flow determines the direction of valuation — a rule that holds in every infrastructure cycle.**

## Price versus valuation

Adding valuation to the picture makes this clearer. At USD 97.18 per share and a market cap of USD 302.98 billion, the price roughly equals the weighted result of "database at 20x as software, OCI at 10x as infrastructure." The market has not treated OCI as cloud, nor has it dumped the database as a legacy relic. **To earn excess returns, you have to bet that this weighting will change.**

## Sources

- Oracle FY2027 Q1 results (reported September 2026): revenue USD 19.345 billion, net income USD 4.679 billion, gross margin 60.0%
- Oracle FY2026 Q2 to Q4 quarterly results: revenue USD 16.058, 17.190 and 19.184 billion
- Quote terminal: December 11, 2026 close USD 97.18, 52-week range USD 94.80 to 248.15, PE 15.24/11.40, market cap USD 302.98 billion
- Company debt and cash balances: public disclosure as of the report date, total debt USD 169.14 billion, cash USD 37.08 billion
- CNBC reports: Wall Street confidence recovers in roughly USD 22 billion infrastructure financing arrangement (2026/12/10)
- Company announcement of September 2025 executive changes: dual-CEO arrangement and Katz moving to executive vice chairman
