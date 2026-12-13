# NVIDIA（NVDA）— Moat Supplement

- Research date：2026/12/13
- Price：127.53 USD
- Market cap：Approximately USD 3.07 trillion (24.07 billion shares)

## Notes

Sources: FY2027Q3 results announcement (2026/11/17), FY2027Q2 10-Q notes (supply commitments USD 279 billion, credit guarantees USD 108.5 billion), AMD 2026Q3 (2026/11/03), Broadcom FY2026Q4 (2026/12/09), TSMC 2026Q3, Oracle FY2027Q1, stockanalysis (2026/12/11). Moat scores are the report's own.

## Moat scorecard, item by item (10-point scale)

| Dimension | Rating | Based on | Boundary |
|---|---|---|---|
| Brand | 9/10 | AI training defaults to Nvidia; its name is on the procurement list | Brands are weaker on the inference side than on the training side |
| Cost | 7/10 | Scale brings unit-cost advantages, but it absorbs part of the HBM and CoWoS price increases | Gross margin already at a high level, limited room for further cost reduction |
| Network effects | 10/10 | CUDA developers, frameworks, operator libraries and paper-reproduction pipelines all revolve around it | Nearly impossible to replicate; can only be circumvented |
| Switching costs | 10/10 | Switching chips means rewriting code, re-tuning clusters and retraining models | Switching costs in inference scenarios are lower than in training |
| License | 6/10 | Export controls act as a negative licence, with the China market valued at zero | Regulatory scope determines the revenue ceiling |
| Capacity priority (add-on) | 9/10 | Supply and capacity commitments of USD 279 billion lock up the next two years of capacity | The balance for this quarter has not yet been disclosed |

> The score is proprietary to this report and based on public information and financial data. Capacity priority is an additional dimension and is not included in the five weighted factors. The five weighted factors (brand, cost, network, switching, licence, each at 20%) give a score of 8.4.

## Competitive landscape (December 2026)

| Players | Route | Latest quarterly revenue | Gross margin | Threat level |
|---|---|---|---|---|
| AMD | General-purpose GPU (MI450) + EPYC | USD 13.4 billion | 56.0% | China: comparable hardware, wide ecosystem gap |
| Broadcom | Custom ASIC + switch chips | USD 35.442 billion | 74.2% | High: capture hyperscaler in-house silicon budgets |
| Cloud providers' in-house chips | TPU, Trainium, MTIA | Not separately disclosed | Not applicable | Medium-high: long-term substitution pressure |
| TSMC | Foundry and packaging | USD 46.72 billion | 65.9% | Low: upstream partners |
| Huawei Ascend | In-house accelerator cards + domestic supply chain | Not disclosed | Not applicable | China: domestic substitution |

> NVIDIA's 74.8% gross margin is for the single quarter of FY2027Q3. AMD, Broadcom and TSMC figures are on their respective latest quarterly reporting bases. Cloud providers' in-house chips and Huawei do not disclose revenue separately.

## Position in the supply chain: three cards plus one new card

The first card is the chip itself. Every generation after Blackwell raises compute per watt, iterating once a year without a single slip.

The second card is the rack-scale system. What it sells is not a GPU but a combination of CPU, GPU, NVLink, switches and the full machine. A rival must build an entire system to beat it, a barrier that keeps most players out.

The third card is networking. NVLink and Spectrum switches let it capture the interconnect inside the rack as well; customers buying its gear do not even have to think about cabling.

**The fourth card is new: priority access to capacity.**USD 279 billion in supply commitments amounts to using cash to lock up the next two years of HBM and advanced packaging. A rival that wants to expand output must first get in line.

These four cards are not parallel but mutually reinforcing. Strong chips make customers willing to write for its operator libraries. More libraries give the rack-scale system ecosystem support. More systems sold pull networking equipment along. Only high shipment volumes earn the right to lock up upstream capacity.**No single card is unsolvable on its own, but stacked together they become path dependency.**

## Why these four are hard to break: a concrete comparison

First, why cost scores only 7. Scale does bring unit-cost advantages, but its suppliers also hold monopoly positions. TSMC's 65.9% gross margin and Micron's 80.7% gross margin show that both upstream and downstream are collecting rent, and it can only pass part of that on to customers. **If a company has no bargaining power over its suppliers, its own cost advantage is not real.** But what does it cost customers to switch? Rewriting operator libraries, retuning communication libraries, revalidating training stability — the full process takes six months to a year. **For a model company, a year equals a generation.**

Look at Broadcom. Custom ASICs can achieve better performance-per-watt because they are tailored to a single model. But customization means doing only one thing: if the model architecture changes, the chip must be redesigned. Cloud providers are willing to pay for certainty, at the cost of flexibility.

Look at cloud providers' in-house chips. TPU, Trainium and MTIA are all advancing, with clear cost advantages, but they serve only their own workloads and are not sold externally. They will capture part of the incremental demand, but not the general-purpose market.

Huawei Ascend is another kind of threat. It does not win on performance; it relies on an irreplaceable local market and policy protection. The approach that assigns zero value to the China market has already priced in this risk in advance. What really needs guarding against is Ascend going overseas alongside Chinese customers' overseas projects.

The cadence of three product generations is another piece of evidence. From Hopper to Blackwell to Vera Rubin, each generation was announced for mass production in its fastest-ramping quarter, with no delays. **This execution capability is itself part of the moat, because even if a competitor designs a chip with equivalent performance, it cannot match this cadence.** Broadcom's custom ASICs can catch up for one generation, but not three.

## The most dangerous rival: not AMD, but customers' balance sheets

List every competitor and none can shake its position within two years. What can truly hurt it is customers being unable to afford it.

Three signals. First, Oracle's gross margin of 64.0%, debt of USD 169.1 billion and negative free cash flow — customers of this type are already at their limit. Second, the cost of financing AI cloud: a one-point rise in rates pushes the payback period on a batch of projects out by a year. Third, Nvidia's own USD 108.5 billion credit guarantee is essentially it backstopping customers — the larger the backstop, the more cash-strapped the customers.

**When the shovel seller starts fronting money to the gold diggers, the gold diggers are out of money.**This is not Nvidia's problem; it is the whole chain's problem, but it stands at the front and feels it first. It can hold off AMD's MI450; it cannot hold off customers' capex budgets.

One more layer. Customers running out of money does not happen all at once; it usually comes in three steps. First, extended payment terms and rising receivables. Then, demands that suppliers provide financing or guarantees. Finally, order cuts.**Receivables at 70% of revenue means step one is already underway; the USD 108.5 billion guarantee means step two has begun.**When step three arrives depends on when the financing window closes.

That is also why the moat scores 9, not 10. A wall that holds off competitors cannot hold off customers running out of money — and the latter is happening now. However deep a company's moat, someone still has to pay for the revenue. This is the sixth point beyond the moat score, and the reason for giving only 9 this time.

## Sources

- NVIDIA FY2027 Q3 results announcement (2026/11/17): revenue USD 115.844 billion, net profit USD 65.287 billion, data center USD 107.6 billion
- NVIDIA 10-Q delayed filing announcement (2026/12/04): board investigation and export-control review, among other matters, remain incomplete
- NVIDIA FY2027 Q2 10-Q: supply and capacity commitments USD 279 billion, credit guarantee cap USD 108.5 billion, cloud service purchase commitments USD 36 billion
- stockanalysis NVIDIA quarterly financial statements and statistics page (2026/12/11): PE 13.70, forward 8.83, gross margin 74.92%, net margin 62.54%, ROE 117.36%, Beta 2.32
- Daily close vs 52-week range (2025/12/13 to 2026/12/11): USD 127.53, range USD 125.53 to USD 239.24, 52-week -30.61%
- Media interpretation of the 10-Q figures (early December 2026): cloud service agreements plus data center leases not yet commenced total about USD 102 billion, which the company has not recognized
