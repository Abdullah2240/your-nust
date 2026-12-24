# Economic and revenue model validation (Deliverable 3, section 3.5)

Compares the Assignment 2 economic model with what the built system and the load experiment actually showed. Every table in section 3 and 4 comes from `economics_validation.py`, which imports the Assignment 2 model unchanged and first checks that it reproduces the published totals, profits and break-even points. Measurements are from `EXPERIMENT_RESULTS.md` (live site, 13 Dec 2026, t3.small).

## 1. Summary

1. **The cost model held up where it was tested.** Low and normal scenarios are unchanged: compute, storage, network and monitoring all come out the same.
2. **The peak scenario was over-provisioned.** A t3.small handled 100 concurrent users with no errors and p95 of 2.0 to 2.3 s (target: under 3 s), using 1.34 of about 1.9 GB of memory. A t3.medium was not needed. Peak monthly cost falls from $247.25 to $212.50, profit rises from $152.75 to $187.50, and break-even falls from 4,169 to 3,298 monthly users.
3. **Network cost was overestimated.** Using the measured response sizes, egress is about 1.8, 19 and 66 GB per month, against 15, 80 and 250 GB assumed. All three stay inside the free 100 GB, so the $16.39 egress charge in the peak scenario disappears.
4. **Labour, not infrastructure, is the cost.** Maintainer time is 52 to 63 percent of every scenario. Measured infrastructure is about $22 per month for a single t3.small stack. This is the one large number the experiment cannot validate.
5. **Real traffic uses almost none of the machine.** The model's own request volumes need under 0.5 percent of the t3.small's CPU even at peak, so unit cost is set by fixed costs, not by traffic.

## 2. What is measured and what is assumed

| Input | Source | Status |
|---|---|---|
| Throughput, latency, CPU, memory, containers per scenario | Load experiment, `experiment/results/` | **Measured** |
| Response size of the cafeteria menu (62,308 B) and home page | Live site | **Measured** |
| Lost & Found and Projects response size | Live site, lists were empty (60 B) | **Measured, but a floor** |
| Requests per month per scenario | Assignment 2 (daily users x 30 x 40) | Assumption from Assignment 2 |
| Busiest hour carries 10x the average rate | This document | Assumption |
| App shell (420 KB, not compressed) loaded 4 times per user per month | This document | Assumption |
| 200 bytes per Nginx log line | This document | Assumption |
| All prices | Assignment 2, Appendix A | Several still marked [VERIFY] |
| Pricing to NUST and vendors, maintainer hours | Assignment 2 | **Not testable by this experiment** |

## 3. Assignment 2 predictions against measurements

| Item | Assignment 2 | Measured | Result |
|---|---|---|---|
| Instance for peak | t3.medium | t3.small: 100 users, 0 errors, p95 1,993 to 2,337 ms | Over-provisioned |
| Memory, low / normal / peak | 0.8 / 1.1 / about 2 GB | 0.89 / 0.89 / 1.34 GB | Low close; normal and peak lower |
| Containers | 3 / 3 / 5 | 4 / 4 / 6 (Nginx counted) | Consistent |
| p95 target | under 1 s normal, under 3 s peak | 0.21 s normal, 2.0 to 2.3 s peak | Met |
| Error rate at 100 users | under 1 % | 0 % | Met |
| Throughput at 5 / 25 / 100 users | 15 to 20 / 70 to 100 / 250 to 400 req/s | 4.2 / 21.7 / 75 to 89 req/s | **Not comparable** (see below) |
| Egress per month | 15 / 80 / 250 GB | 1.8 / 19 / 66 GB (estimate) | Overestimated 4 to 8 times |
| Log volume per month | 1 / 3 / 8 GB | 0.01 / 0.14 / 0.48 GB (estimate) | Overestimated; inside the free 5 GB |
| Atlas free tier limit, 100 operations per second | A reason to move up a tier | 89 req/s handled with no errors | Limit not reached |
| EBS 20 GB | Enough | 27 % used | Confirmed |
| Alarms and custom metrics | Inside the free tier | 3 alarms, 4 metrics | Confirmed |
| Elastic IP | $3.65 per month | One Elastic IP, associated | Confirmed |

**Why the throughput row is not comparable.** Assignment 2 modelled each virtual user as four page requests followed by a one second pause. The experiment used one request per iteration with a think time of 1 s (low and normal) and 0.3 s (peak). The measured ceiling under the profile we ran was 75 to 89 req/s, limited by the single-threaded `campus` process and the 62 KB menu. The 250 to 400 req/s stress figure was **not reproduced and is unverified on a t3.small**.

## 4. A. Cloud provider perspective

### 4.1 Resource consumption (measured)

| | Low (5 users) | Normal (25) | Peak (100) | Peak, scaled out |
|---|---|---|---|---|
| Throughput | 4.2 req/s | 21.7 req/s | 75.2 req/s | 88.8 req/s |
| CPU, average | 5.5 % | 12.3 % | 37.2 % | 46.7 % |
| Memory used | 891 MB | 891 MB | 1,019 MB | 1,342 MB |
| Containers | 4 | 4 | 4 | 6 |

Marginal CPU is about 10.6 ms per request. Scaling out added 323 MB for two containers, so about six containers is the memory limit of a t3.small. Scaling out on one instance costs nothing extra per hour.

### 4.2 Monthly cost: Assignment 2 plan against validated

| | Low | Normal | Peak plan | Peak validated |
|---|---|---|---|---|
| Compute (EC2) | $16.35 | $16.35 | $32.70 | **$16.35** |
| Storage (EBS, S3, Atlas) | $1.88 | $17.09 | $62.49 | $62.49 |
| Network (IPv4, egress) | $3.65 | $3.65 | $20.04 | **$3.65** |
| Operations (labour + monitoring) | $32.00 | $64.00 | $130.01 | **$128.00** |
| Other (email, domain) | $1.03 | $1.30 | $2.00 | $2.00 |
| **Total** | **$54.91** | **$102.39** | **$247.25** | **$212.50** |

Low and normal are identical to the plan: their compute is unchanged and their egress was already inside the free allowance.

### 4.3 Operational expenditure

Labour is 58 %, 63 % and 52 % of the total. Infrastructure without labour is $22.91, $38.39 and $119.25 in the plan. Measured operations were quick: redeploying one service took 2.5 s with a 3.3 s gap, a full redeploy about 40 s, and a backup with restore test about 30 s. These support the claim that upkeep is light, but **the 4, 8 and 16 maintainer hours per month were not measured** and remain an assumption.

### 4.4 Pricing model and revenue

The pricing model (a $40 platform fee, $0.04 per monthly active user, $5 per featured vendor) is unchanged. The experiment cannot test whether NUST Student Affairs would pay it, so it remains an assumption to defend in the report. What the experiment adds is the cost side of the margin.

| | Low | Normal | Peak plan | Peak validated |
|---|---|---|---|---|
| Revenue | $62.00 | $150.00 | $400.00 | $400.00 |
| Cost | $54.91 | $102.39 | $247.25 | $212.50 |
| **Profit** | **$7.09** | **$47.61** | **$152.75** | **$187.50** |
| Cost per 1,000 requests | $0.92 | $0.14 | $0.10 | $0.09 |
| Break-even monthly users | 122 | 805 | 4,169 | 3,298 |
| AWS revenue from this workload | $21.91 | $22.39 | $58.25 | $23.50 |

**Atlas tier is a risk decision, not a capacity need.** The experiment ran on the free M0 cluster at 89 req/s with no errors. The plan moves to Flex ($15) at normal demand and M10 ($60) at peak. If the team kept M0, profit would be about $62.61 at normal and $247.50 at peak. M0 has no uptime commitment and fewer protections, so moving up a tier can still be justified as production practice, but the experiment does not show it is required. The database held little data (328 menu items), so this is not proof for the full-size data.

### 4.5 Utilisation and profitability

Using the model's own request volumes, real traffic needs 0.2, 2.1 and 7.1 of the 1,460 vCPU-hours a t3.small offers each month (0.01 %, 0.14 % and 0.48 %). Even in the busiest hour of the peak scenario (about 9 req/s), the measured 75 req/s leaves about 8 times headroom.

Unit cost falls steeply as the machine is used more, because nearly all infrastructure cost is fixed:

| | Low | Normal | Peak | Peak, scaled out |
|---|---|---|---|---|
| Infrastructure per 1,000 requests at that rate (instance, IPv4, EBS: $0.0299 per hour) | $0.00198 | $0.00038 | $0.00011 | $0.00009 |

The consequence for profitability is that the same instance could carry several times the planned peak traffic. Extra demand adds almost no cost, so profit grows with the number of paying institutions and users, not with infrastructure. This is reasoning from the measurements, not something the experiment tested.

**CPU credit risk.** A t3.small earns CPU credits at a 20 % baseline. Real traffic is far below that. Only if peak stress ran 24 hours a day (47 % CPU) would surplus-credit charges appear, about $19.49 per month [VERIFY price]. This is a boundary case, not an expected cost.

## 5. B. Cloud customer perspective (NUST Student Affairs, vendors, students)

| | Low | Normal | Peak |
|---|---|---|---|
| NUST pays per month (subscription) | $52.00 | $120.00 | $360.00 |
| Per active student per month | $0.173 | $0.060 | $0.045 |
| Per active student per year | $2.08 | $0.72 | $0.54 |
| Per 1,000 requests | $0.87 | $0.17 | $0.15 |
| Students pay | $0 | $0 | $0 |
| Vendors pay (featured listing only) | $10.00 | $30.00 | $40.00 |

- **Low and peak demand:** the bill follows use, from about $52 in a quiet month to $360 in a peak month, instead of paying all year for peak capacity. The validated costs do not change what NUST pays, because the price is set by users, not by our infrastructure.
- **Benefits shown by the experiment:** read pages answered in about 70 ms median at normal load; no errors at 100 concurrent users; one failed service left the other two at 100 % availability; one service can be updated with a gap of about 3 seconds.
- **Saving against the alternative:** Assignment 2 priced a campus server at about $185.83 per month at every demand level plus $1,650 up front. NUST at $120 is cheaper at low and normal demand, with no capital cost. The measurements also show a smaller machine would have been enough, so the on-premises figure is itself on the high side. The alternative was not re-measured.

## 6. Track B: three separate money flows

| Flow | From, to | Amount (normal scenario) |
|---|---|---|
| Infrastructure charges | Your NUST team pays AWS and MongoDB Atlas | $38.39 per month (plan), $23.39 if Atlas stays on the free tier |
| Application revenue | NUST Student Affairs and vendors pay the Your NUST team | $150.00 per month |
| End-user charges | Students pay nothing | $0 |

The application provider's margin is revenue minus both infrastructure and labour. AWS earns about $22 per month from this workload.

## 7. Initial estimates against actual cost

| Cost line | Assignment 2 | Validated | Basis |
|---|---|---|---|
| Compute, low and normal | $16.35 | $16.35 | Same instance type as planned |
| Compute, peak | $32.70 | $16.35 | Measured capacity |
| Network, low and normal | $3.65 | $3.65 | Egress was already free |
| Network, peak | $20.04 | $3.65 | Egress estimated from measured response size |
| Monitoring | $0 to $2.01 | $0 | Logs far below the free 5 GB |
| Atlas | $0 / $15 / $60 | $0 / $15 / $60 | Kept as planned; see 4.4 |
| Labour | $32 / $64 / $128 | $32 / $64 / $128 | Not measured |

Expected bill so far: the instance has run about 58 hours (about $1.30), plus the Elastic IP ($0.29) and EBS ($0.14), about **$1.73**. CloudFront, S3, SNS, the three alarms and Atlas M0 are inside free tiers. **This must be compared with the real AWS Billing page** (see section 8).

## 8. Limits, and what still needs doing

- One load generator over the internet; reads only; short runs, one per scenario. The server was only 40 to 55 % busy at peak, so the client's connection may have limited throughput.
- Two of the three services returned empty lists, so response sizes (and egress) are a floor for real data. Doubling the average response still keeps peak egress near 130 GB, a charge of about $3.50.
- The 10 times busiest-hour factor, 4 shell downloads per user and 200 bytes per log line are assumptions.
- The A2 stress profile (250 to 400 req/s) was not reproduced.
- Prices marked [VERIFY] in `assignment2/economics.py` must be checked in the AWS Pricing Calculator before submission. Status after a first web search on 14 Dec (leads only, to be confirmed by the team):

| Price | Assignment 2 | What the search found | Status |
|---|---|---|---|
| EC2 t3.small, Mumbai | $0.0224 per hour | Two third-party price sites agree; not read from AWS itself | Likely right, confirm |
| EC2 t3.medium, Mumbai | $0.0448 per hour | One third-party site; only a partial table | Likely right, confirm |
| EBS gp3, Mumbai | $0.0912 per GB-month | **Not found** (only the generic $0.08 example) | Unchecked |
| Data transfer out, Mumbai | $0.1093 per GB after 100 GB free | 100 GB free allowance confirmed; **Mumbai rate not found** | Rate unchecked |
| Atlas Flex | $15 per month | $8 to $30 per month, capped at $30, 5 GB, 100 ops/s | In range, so $15 is a reasonable midpoint |
| Atlas M10 | $60 per month | $0.08 per hour, about $57 per month | About $3 high |
| S3, CloudWatch Logs, SES, surplus CPU credits | see Appendix A | **Not searched** | Unchecked |

  Nothing found so far changes a conclusion: the only price that matters for the peak result is the t3.medium against the t3.small, and the two sources agree on that. The M10 difference would add about $3 of profit at peak.
- **Evidence to capture for the report:** AWS Billing, Bills and Cost Explorer (by service) for December, the budget page, and the CloudWatch CPU and credit graphs for the load-test window.
- The labour hours and the revenue model are assumptions the team has to defend. No measurement here supports or contradicts them.
