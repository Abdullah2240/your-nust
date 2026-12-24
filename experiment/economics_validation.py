"""Deliverable 3, section 3.5: validate the Assignment 2 economic model with measured results.

Run:  python economics_validation.py   (prints Markdown tables, writes economics_validation_results.json)

It imports the Assignment 2 model unchanged (../assignment2/economics.py), first proves it
reproduces the published Assignment 2 numbers, then recomputes the model with values taken from the
load experiment (EXPERIMENT_RESULTS.md) and from the built application.
"""
import copy
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "assignment2"))
import economics as A2  # noqa: E402

# ---- 1. Self-check: the imported model must reproduce the published Assignment 2 report ----
PUBLISHED = {
    "total": {"Low": 54.91, "Normal": 102.39, "Peak": 247.25},
    "profit": {"Low": 7.09, "Normal": 47.61, "Peak": 152.75},
    "breakeven": {"Low": 122, "Normal": 805, "Peak": 4169},
}
for name, s in A2.SCENARIOS.items():
    c, r = A2.cost(s), A2.revenue(name, s)
    assert round(c["total"], 2) == PUBLISHED["total"][name], f"{name} total {c['total']:.2f}"
    assert round(r["total"] - c["total"], 2) == PUBLISHED["profit"][name], f"{name} profit"


def breakeven(name, s):
    """Same formula as economics.py: fixed cost vs. revenue per active user."""
    variable_per_mau = (s["emails"] / 1000 * A2.PRICE["email_1k"]) / s["mau"]
    fixed = A2.cost(s)["total"] - variable_per_mau * s["mau"]
    fixed_revenue = A2.PLATFORM_FEE + A2.VENDOR_FEE * A2.VENDORS[name]
    return max(0.0, (fixed - fixed_revenue) / (A2.PRICE_PER_MAU - variable_per_mau))


for name, s in A2.SCENARIOS.items():
    assert round(breakeven(name, s)) == PUBLISHED["breakeven"][name], f"{name} break-even"

# ---- 2. Measured values (EXPERIMENT_RESULTS.md, 13 Dec 2026, live site, t3.small) ----
MEASURED = {
    # 60 s runs, 0 errors in all. rps, p95 (ms), server CPU % (avg), memory used (MB), containers
    "Low": dict(users=5, rps=4.2, p95=233, cpu=5.5, mem_mb=891, containers=4),
    "Normal": dict(users=25, rps=21.7, p95=208, cpu=12.3, mem_mb=891, containers=4),
    "Peak": dict(users=100, rps=75.2, p95=2337, cpu=37.2, mem_mb=1019, containers=4),
    "Peak, scaled out": dict(users=100, rps=88.8, p95=1993, cpu=46.7, mem_mb=1342, containers=6),
}
VCPUS, INSTANCE_MEM_MB = 2, 1900
# Response sizes in bytes. Cafeteria menu and home page measured on the live site; the other two
# lists were empty (60 B) when measured, so the average below is a floor for real data.
SIZES = {"cafeterias/items": 62308, "lost-found": 60, "projects": 60, "index.html": 1220}
MIX = {"cafeterias/items": 0.35, "lost-found": 0.25, "projects": 0.25, "index.html": 0.15}  # loadtest.mjs
AVG_REQUEST_BYTES = sum(SIZES[k] * MIX[k] for k in MIX)
APP_SHELL_BYTES = int((389.48 + 29.11 + 1.22) * 1000)  # built JS + CSS + html, not compressed
SHELL_LOADS_PER_USER_MONTH = 4  # assumption: browser cache refreshed by releases
PEAK_HOUR_FACTOR = 10  # assumption: the busiest hour carries 10x the average request rate
LOG_BYTES_PER_REQUEST = 200  # assumption: one Nginx access-log line
T3_SURPLUS_CREDIT_USD = 0.05  # per vCPU-hour [VERIFY]; t3 unlimited mode
T3_SMALL_BASELINE = 0.20  # per vCPU

out = {"avg_request_bytes": AVG_REQUEST_BYTES, "scenarios": {}}
SECONDS_MONTH = 30 * 24 * 3600
cpu_ms = {k: v["cpu"] / 100 * VCPUS / v["rps"] * 1000 for k, v in MEASURED.items()}
marginal_cpu_ms = sum(cpu_ms[k] for k in ("Normal", "Peak", "Peak, scaled out")) / 3

# ---- 3. Demand per scenario, taken from the Assignment 2 model itself ----
validated = {}
for name, s in A2.SCENARIOS.items():
    req = s["dau"] * 30 * 40
    avg_rps = req / SECONDS_MONTH
    egress_gb = (req * AVG_REQUEST_BYTES + s["mau"] * SHELL_LOADS_PER_USER_MONTH * APP_SHELL_BYTES) / 1e9
    cpu_hours = req * marginal_cpu_ms / 1000 / 3600
    v = copy.deepcopy(s)
    v["egress_gb"] = round(egress_gb, 1)
    v["logs_gb"] = round(req * LOG_BYTES_PER_REQUEST / 1e9, 2)
    v["instance"] = "t3.small"
    v["containers"] = 4
    validated[name] = v
    out["scenarios"][name] = dict(
        requests_month=req, avg_rps=avg_rps, peak_hour_rps=avg_rps * PEAK_HOUR_FACTOR,
        egress_gb=egress_gb, vcpu_hours_used=cpu_hours,
        cpu_share_of_month=cpu_hours / (VCPUS * 730),
        headroom_vs_measured_peak=MEASURED["Peak"]["rps"] / (avg_rps * PEAK_HOUR_FACTOR),
    )

# ---- 4. Recompute the model: A2 plan vs. validated ----
rows = {}
for name in A2.SCENARIOS:
    a, v = A2.cost(A2.SCENARIOS[name]), A2.cost(validated[name])
    rev = A2.revenue(name, A2.SCENARIOS[name])["total"]
    req = A2.SCENARIOS[name]["dau"] * 30 * 40
    aws = lambda c, s: c["compute"] + c["storage"] - A2.PRICE["atlas"][s["atlas"]] + c["network"] + (c["operations"] - s["ops_hours"] * A2.OPS_RATE) + (c["other"] - A2.PRICE["domain_month"])
    rows[name] = dict(
        a2=a, validated=v, revenue=rev,
        a2_profit=rev - a["total"], validated_profit=rev - v["total"],
        a2_per_1k=a["total"] / req * 1000, validated_per_1k=v["total"] / req * 1000,
        a2_breakeven=breakeven(name, A2.SCENARIOS[name]), validated_breakeven=breakeven(name, validated[name]),
        aws_a2=aws(a, A2.SCENARIOS[name]), aws_validated=aws(v, validated[name]),
        infra_only_validated=v["total"] - A2.SCENARIOS[name]["ops_hours"] * A2.OPS_RATE,
    )
out["model"] = rows
out["cpu_ms_per_request"] = cpu_ms
out["marginal_cpu_ms"] = marginal_cpu_ms

# Peak load held 24 hours a day would exceed the t3.small baseline: cost of that case.
surplus_vcpus = max(0.0, (MEASURED["Peak, scaled out"]["cpu"] / 100 - T3_SMALL_BASELINE) * VCPUS)
out["sustained_stress_credit_cost"] = surplus_vcpus * 730 * T3_SURPLUS_CREDIT_USD

m = lambda x: f"${x:,.2f}"
P = print
P("### Request volumes and utilisation, from the Assignment 2 demand figures\n")
P("| | Low | Normal | Peak |\n|---|---|---|---|")
for key, label, f in [("requests_month", "Requests per month", "{:,.0f}"), ("avg_rps", "Average requests/s", "{:.2f}"),
                      ("peak_hour_rps", f"Busiest-hour requests/s ({PEAK_HOUR_FACTOR}x average)", "{:.1f}"),
                      ("headroom_vs_measured_peak", "Headroom: measured t3.small peak (75 req/s) / busiest hour", "{:.0f}x"),
                      ("egress_gb", "Estimated EC2 egress, GB/month", "{:.1f}"),
                      ("vcpu_hours_used", "vCPU-hours used per month (1,460 available)", "{:.1f}"),
                      ("cpu_share_of_month", "CPU share used by traffic", "{:.2%}")]:
    P(f"| {label} | " + " | ".join(f.format(out["scenarios"][n][key]) for n in A2.SCENARIOS) + " |")
P(f"\nAverage response: {AVG_REQUEST_BYTES/1000:.1f} KB per request (measured mix); app shell {APP_SHELL_BYTES/1000:.0f} KB uncompressed. "
  f"Marginal CPU: {marginal_cpu_ms:.1f} ms per request.\n")
P("### Monthly cost: Assignment 2 plan vs. validated\n")
P("| | Low plan | Low validated | Normal plan | Normal validated | Peak plan | Peak validated |\n|---|---|---|---|---|---|---|")
for k, label in [("compute", "Compute (EC2)"), ("storage", "Storage (EBS, S3, Atlas)"), ("network", "Network (IPv4, egress)"),
                 ("operations", "Operations (labour + monitoring)"), ("other", "Other (email, domain)"), ("total", "**Total**")]:
    cells = []
    for n in A2.SCENARIOS:
        cells += [m(rows[n]["a2"][k]), m(rows[n]["validated"][k])]
    P(f"| {label} | " + " | ".join(cells) + " |")
P("\n### Profit, unit cost and break-even\n")
P("| | Low plan | Low validated | Normal plan | Normal validated | Peak plan | Peak validated |\n|---|---|---|---|---|---|---|")
cells = []
for n in A2.SCENARIOS:
    cells += [m(rows[n]["revenue"] - rows[n]["a2"]["total"]), m(rows[n]["validated_profit"])]
P("| Profit | " + " | ".join(cells) + " |")
cells = []
for n in A2.SCENARIOS:
    cells += [m(rows[n]["a2_per_1k"]), m(rows[n]["validated_per_1k"])]
P("| Cost per 1,000 requests | " + " | ".join(cells) + " |")
cells = []
for n in A2.SCENARIOS:
    cells += [f"{rows[n]['a2_breakeven']:,.0f}", f"{rows[n]['validated_breakeven']:,.0f}"]
P("| Break-even MAU | " + " | ".join(cells) + " |")
cells = []
for n in A2.SCENARIOS:
    cells += [m(rows[n]["aws_a2"]), m(rows[n]["aws_validated"])]
P("| AWS revenue from this workload | " + " | ".join(cells) + " |")
P(f"\nIf peak load ran 24 hours a day, the t3.small would exceed its CPU baseline: about {m(out['sustained_stress_credit_cost'])} per month of surplus-credit charges [VERIFY price].")
P("\nChecks passed: the imported model reproduced the published totals, profits and break-even points before any value was changed.")

(HERE / "economics_validation_results.json").write_text(json.dumps(out, indent=2, default=float), encoding="utf-8")
