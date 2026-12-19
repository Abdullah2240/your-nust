"""Summarise k6 raw JSON output per scenario and per service.

Usage: python3 -I analyze.py <loadtest dir>
Writes analysis.json in that dir and prints a table.
"""
import json, sys, os, statistics
from collections import defaultdict

D = sys.argv[1]


def pct(vals, p):
    if not vals:
        return None
    vals = sorted(vals)
    k = (len(vals) - 1) * p / 100
    f = int(k)
    c = min(f + 1, len(vals) - 1)
    return vals[f] + (vals[c] - vals[f]) * (k - f)


out = {}
for sc in ("low", "normal", "peak"):
    path = os.path.join(D, f"raw_{sc}.json")
    if not os.path.exists(path):
        continue
    dur = defaultdict(list)
    status = defaultdict(lambda: defaultdict(int))
    per_sec = defaultdict(int)
    t_first = t_last = None
    with open(path) as fh:
        for line in fh:
            o = json.loads(line)
            if o.get("type") != "Point":
                continue
            m, d = o["metric"], o["data"]
            tags = d.get("tags", {})
            if tags.get("group", "") != "" or "service" not in tags:
                continue  # setup() health check has no service tag
            svc = tags["service"]
            if m == "http_req_duration":
                dur[svc].append(d["value"])
                dur["all"].append(d["value"])
                ts = d["time"][:19]
                per_sec[ts] += 1
                t_first = ts if t_first is None or ts < t_first else t_first
                t_last = ts if t_last is None or ts > t_last else t_last
            elif m == "http_reqs":
                status[svc][tags.get("status", "?")] += 1
    res = {"window_utc": [t_first, t_last], "services": {}}
    for svc, v in dur.items():
        res["services"][svc] = {
            "requests": len(v),
            "avg": round(statistics.mean(v), 1),
            "med": round(pct(v, 50), 1),
            "p95": round(pct(v, 95), 1),
            "p99": round(pct(v, 99), 1),
            "max": round(max(v), 1),
        }
    res["status"] = {k: dict(v) for k, v in status.items()}
    secs = sorted(per_sec.items())
    res["throughput_per_sec_max"] = max(n for _, n in secs) if secs else None
    out[sc] = res

with open(os.path.join(D, "analysis.json"), "w") as fh:
    json.dump(out, fh, indent=2)

for sc, r in out.items():
    print(f"\n== {sc}  {r['window_utc']}  peak 1s throughput {r['throughput_per_sec_max']}")
    for svc in ("all", "core", "campus", "matching"):
        s = r["services"].get(svc)
        if s:
            print(f"  {svc:9} n={s['requests']:6} avg={s['avg']:8} med={s['med']:8} p95={s['p95']:8} p99={s['p99']:8} max={s['max']}")
    print("  status:", r["status"])
