"""Your NUST - Assignment 2 economic model.

Every number in the report's economics section comes from this script, so the
arithmetic stays consistent. Run:  python economics.py  (prints Markdown tables)

Prices: AWS ap-south-1 (Mumbai) on-demand, Linux, USD, accessed 6 Dec 2026.
Items marked VERIFY came from third-party price lists and must be checked in the
AWS Pricing Calculator before submission.
"""
import json
import sys

HOURS = 730  # hours in an average month

PRICE = {
    "t3.small_hr": 0.0224,        # EC2 t3.small, Mumbai
    "t3.medium_hr": 0.0448,       # VERIFY: t3.medium, Mumbai (2x t3.small)
    "ebs_gp3_gb": 0.0912,         # VERIFY: EBS gp3 per GB-month, Mumbai
    "ipv4_hr": 0.005,             # public IPv4 address (Elastic IP), all regions
    "s3_gb": 0.025,               # VERIFY: S3 Standard per GB-month, Mumbai
    "s3_put_1k": 0.005,           # VERIFY: S3 PUT requests per 1,000
    "egress_gb": 0.1093,          # VERIFY: data transfer out beyond the free 100 GB
    "egress_free_gb": 100,        # free internet egress per month (aggregate)
    "cloudfront_free_gb": 1024,   # CloudFront always-free 1 TB per month
    "logs_ingest_gb": 0.67,       # VERIFY: CloudWatch Logs ingestion per GB, Mumbai
    "logs_free_gb": 5,            # CloudWatch Logs free tier
    "cw_custom_metric": 0.30,     # per custom metric beyond the 10 free
    "cw_free_metrics": 10,
    "cw_alarm": 0.10,             # per standard alarm beyond the 10 free
    "cw_free_alarms": 10,
    "email_1k": 0.10,             # Amazon SES per 1,000 emails
    "atlas": {"M0": 0.0, "Flex": 15.0, "M10": 60.0},  # VERIFY: MongoDB Atlas monthly
    "domain_month": 1.0,          # ~USD 12/year after the free Student Pack year
}

# Three demand scenarios. The concurrent-user figures match the load-test plan
# for Deliverable 3 (5, 25 and 100 virtual users).
SCENARIOS = {
    "Low": dict(
        mau=300, dau=50, concurrent=5, instance="t3.small", instances=1, containers=3,
        atlas="M0", images_gb=2, new_images=300, egress_gb=15, emails=300, logs_gb=1,
        custom_metrics=4, alarms=3, ops_hours=4,
    ),
    "Normal": dict(
        mau=2000, dau=600, concurrent=25, instance="t3.small", instances=1, containers=3,
        atlas="Flex", images_gb=10, new_images=2500, egress_gb=80, emails=3000, logs_gb=3,
        custom_metrics=4, alarms=3, ops_hours=8,
    ),
    "Peak": dict(
        mau=8000, dau=2000, concurrent=100, instance="t3.medium", instances=1, containers=5,
        atlas="M10", images_gb=25, new_images=9000, egress_gb=250, emails=10000, logs_gb=8,
        custom_metrics=4, alarms=3, ops_hours=16,
    ),
}

OPS_RATE = 8.0   # USD per hour, part-time student maintainer (commercial operation)
EBS_GB = 20

# Revenue model (application provider = Your NUST team):
#  1. Institutional subscription paid by NUST Student Affairs:
#     platform fee + price per monthly active user (MAU).
#  2. Optional "featured" menu listing for campus food vendors.
#  Students (end users) pay nothing. No advertising and no sale of user data.
PLATFORM_FEE = 40.0      # USD per month
PRICE_PER_MAU = 0.04     # USD per monthly active user
VENDOR_FEE = 5.0         # USD per featured vendor per month
VENDORS = {"Low": 2, "Normal": 6, "Peak": 8}


def cost(s):
    p = PRICE
    compute = p[f"{s['instance']}_hr"] * HOURS * s["instances"]
    storage = (
        EBS_GB * p["ebs_gp3_gb"] * s["instances"]
        + s["images_gb"] * p["s3_gb"]
        + s["new_images"] / 1000 * p["s3_put_1k"]
        + p["atlas"][s["atlas"]]
    )
    # Images go out through CloudFront (inside its free 1 TB); pages and API
    # responses go out from EC2 (first 100 GB free).
    network = (
        p["ipv4_hr"] * HOURS * s["instances"]
        + max(0, s["egress_gb"] - p["egress_free_gb"]) * p["egress_gb"]
    )
    monitoring = (
        max(0, s["logs_gb"] - p["logs_free_gb"]) * p["logs_ingest_gb"]
        + max(0, s["custom_metrics"] - p["cw_free_metrics"]) * p["cw_custom_metric"]
        + max(0, s["alarms"] - p["cw_free_alarms"]) * p["cw_alarm"]
    )
    operations = s["ops_hours"] * OPS_RATE + monitoring
    other = s["emails"] / 1000 * p["email_1k"] + p["domain_month"]
    total = compute + storage + network + operations + other
    return dict(compute=compute, storage=storage, network=network,
                operations=operations, other=other, total=total)


def revenue(name, s, mau=None):
    mau = s["mau"] if mau is None else mau
    subscription = PLATFORM_FEE + PRICE_PER_MAU * mau
    vendors = VENDOR_FEE * VENDORS[name]
    return dict(subscription=subscription, vendors=vendors, total=subscription + vendors)


def money(x):
    return f"${x:,.2f}"


def main():
    rows = {}
    for name, s in SCENARIOS.items():
        c, r = cost(s), revenue(name, s)
        rows[name] = dict(cost=c, revenue=r, profit=r["total"] - c["total"],
                          per_user=c["total"] / s["mau"],
                          per_request=c["total"] / (s["dau"] * 30 * 40) * 1000)

    out = []
    out.append("### Monthly operating cost (C_monthly)\n")
    out.append("| Component | Low | Normal | Peak |\n|---|---|---|---|")
    for k, label in [("compute", "C_compute"), ("storage", "C_storage (EBS, S3, Atlas)"),
                     ("network", "C_network (IPv4, egress)"),
                     ("operations", "C_operations (maintainer + monitoring)"),
                     ("other", "C_other (email, domain)"), ("total", "**C_monthly**")]:
        out.append(f"| {label} | " + " | ".join(money(rows[n]['cost'][k]) for n in SCENARIOS) + " |")

    out.append("\n### Monthly revenue (R_monthly) and profit\n")
    out.append("| Item | Low | Normal | Peak |\n|---|---|---|---|")
    out.append("| Monthly active users | " + " | ".join(f"{SCENARIOS[n]['mau']:,}" for n in SCENARIOS) + " |")
    out.append("| Subscription (fee + MAU x price) | " + " | ".join(money(rows[n]['revenue']['subscription']) for n in SCENARIOS) + " |")
    out.append("| Featured vendor listings | " + " | ".join(money(rows[n]['revenue']['vendors']) for n in SCENARIOS) + " |")
    out.append("| **R_monthly** | " + " | ".join(money(rows[n]['revenue']['total']) for n in SCENARIOS) + " |")
    out.append("| **Profit = R - C** | " + " | ".join(money(rows[n]['profit']) for n in SCENARIOS) + " |")
    out.append("| Cost per MAU | " + " | ".join(money(rows[n]['per_user']) for n in SCENARIOS) + " |")
    out.append("| Cost per 1,000 requests (40 requests per daily user) | " + " | ".join(money(rows[n]['per_request']) for n in SCENARIOS) + " |")

    # Break-even per infrastructure tier: fixed cost vs. revenue per MAU.
    out.append("\n### Break-even per infrastructure tier\n")
    out.append("| Tier | Fixed cost | Fixed revenue (fee + vendors) | Margin per MAU | Break-even MAU | Tier sized for |\n|---|---|---|---|---|---|")
    for name, t in SCENARIOS.items():
        variable_per_mau = (t["emails"] / 1000 * PRICE["email_1k"]) / t["mau"]
        fixed = cost(t)["total"] - variable_per_mau * t["mau"]
        fixed_revenue = PLATFORM_FEE + VENDOR_FEE * VENDORS[name]
        margin = PRICE_PER_MAU - variable_per_mau
        breakeven = max(0.0, (fixed - fixed_revenue) / margin)
        rows[name]["breakeven_mau"] = breakeven
        out.append(f"| {name} ({t['instance']}, Atlas {t['atlas']}) | {money(fixed)} | {money(fixed_revenue)} "
                   f"| {money(margin)} | {breakeven:,.0f} | {t['mau']:,} MAU |")
    s = SCENARIOS["Normal"]

    # Sensitivity: +/-50% demand (MAU) and +/-50% resource unit prices, Normal scenario.
    out.append("\n### Sensitivity (Normal scenario, profit per month)\n")
    out.append("| | Resource prices -50% | Resource prices as planned | Resource prices +50% |\n|---|---|---|---|")
    base_cost = cost(s)
    infra = base_cost["total"] - s["ops_hours"] * OPS_RATE
    for label, f in [("Demand -50%", 0.5), ("Demand as planned", 1.0), ("Demand +50%", 1.5)]:
        cells = []
        for pf in (0.5, 1.0, 1.5):
            r = revenue("Normal", s, mau=s["mau"] * f)["total"]
            cells.append(money(r - (infra * pf + s["ops_hours"] * OPS_RATE)))
        out.append(f"| {label} | " + " | ".join(cells) + " |")

    # Non-cloud alternative: a campus server bought for peak demand.
    server, ups, life, power, admin_hours = 1400.0, 250.0, 36, 12.0, 16
    onprem = (server + ups) / life + power + admin_hours * OPS_RATE
    out.append(f"\n**On-premises alternative:** server USD {server:,.0f} + UPS USD {ups:,.0f} "
               f"over {life} months, ~USD {power:.0f}/month power and internet share, "
               f"{admin_hours} h/month admin -> about {money(onprem)} per month at every demand "
               f"level, plus up-front capital of {money(server + ups)}.")

    text = "\n".join(out)
    sys.stdout.buffer.write((text + "\n").encode("utf-8"))
    with open("economics_results.json", "w", encoding="utf-8") as f:
        json.dump(rows, f, indent=2)


if __name__ == "__main__":
    main()
