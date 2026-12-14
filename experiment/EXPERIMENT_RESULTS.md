# Your NUST: workload experiment and operational scenarios (Deliverable 3, sections 3.3 and 3.4)

Run on 2026-12-13 against the live site https://yournust.duckdns.org, version v1.1.0 (commit 4ddc36c).
Raw results: `results\*.json` (per scenario, with a per-second timeline). Server samples: `samples_2026-12-13.csv` on the instance (`/home/ubuntu`).

## Setup

- **System under test:** one EC2 t3.small (2 vCPU, 2 GB RAM, Ubuntu 24.04, ap-south-1) running Docker: `core`, `campus`, `matching` (same image, `SERVICE` picks the role) and an Nginx proxy. MongoDB Atlas free tier (Mumbai) is the shared database.
- **Load generator:** `loadtest.mjs` (Node, no dependencies), run from a laptop in Pakistan over the public internet. Each virtual user loops: pick an endpoint, request it, read the whole response, wait a think time.
- **Request mix (anonymous GET only, nothing written to the database):** 35% `/api/cafeterias/items` (campus), 25% `/api/lost-found` (campus), 25% `/api/projects` (matching), 15% `/` (core).
- **Server measurements:** `sampler.sh` wrote CPU busy %, memory used and container count every 5 seconds. Averages below are over each scenario's 60 seconds (12-13 samples).

## 3.3 Workload table

| Performance metric | Low demand | Normal demand | Peak demand | Peak, scaled out (manual) |
|---|---|---|---|---|
| Virtual users | 5 | 25 | 100 | 100 |
| Think time between requests | 1.0 s | 1.0 s | 0.3 s | 0.3 s |
| Requests processed (60 s) | 257 | 1,319 | 4,620 | 5,449 |
| Errors | 0 | 0 | 0 | 0 |
| Throughput | 4.2 req/s | 21.7 req/s | 75.2 req/s | 88.8 req/s |
| Response time, median | 74 ms | 72 ms | 730 ms | 666 ms |
| Response time, 95th percentile | 233 ms | 208 ms | 2,337 ms | 1,993 ms |
| Response time, 99th percentile | 481 ms | 235 ms | 2,831 ms | 2,817 ms |
| Slowest response | n/a | n/a | 4,957 ms | 6,090 ms |
| CPU utilisation (average / max) | 5.5% / 11.3% | 12.3% / 23.7% | 37.2% / 43.2% | 46.7% / 56.5% |
| Memory used (average) | 891 MB | 891 MB | 1,019 MB | 1,342 MB |
| Containers running | 4 | 4 | 4 | 6 |
| Estimated operating cost | see below | see below | see below | see below |

Per service, at peak (95th percentile in brackets):

| Service | Peak, 1 copy each | Peak, `campus` x2 and `matching` x2 |
|---|---|---|
| core | median 69 ms (91) | median 69 ms (90) |
| campus | median 1,374 ms (2,575) | median 857 ms (2,174) |
| matching | median 461 ms (760) | median 502 ms (774) |

### What the numbers show

- **How resources respond:** CPU rises roughly in step with load (5% to 12% to 37%) and memory stays flat until extra containers are added. Latency is flat from low to normal demand (about 72 ms median, mostly network distance to Mumbai), then degrades sharply at peak.
- **Bottleneck:** the `campus` service. `/api/cafeterias/items` returns a 62 KB response (328 menu items), while `/api/lost-found` and `/api/projects` return 60 bytes each because those tables are empty. One `campus` process is a single Node thread, so it saturates one core while the 2-core host is only about 40% busy.
- **Scaling:** manual, not automatic (Docker Compose `--scale`). Adding a second `campus` copy cut the `campus` median by 38% (1,374 ms to 857 ms) and raised total throughput by 18% (75 to 89 req/s). Nginx balanced across the copies (checked with the `X-Served-By` header). Memory rose by about 320 MB for two extra containers, so a t3.small can hold about six containers, not many more.
- **Release of resources:** scaling back to one copy each removed the extra containers; memory fell from 1,342 MB to 969 MB and CPU to 1.6% idle within 15 seconds.
- **Cost:** compute is a fixed instance price, so scaling containers on one instance adds no hourly cost but does consume the memory headroom. Scenario cost is just run time times the hourly price. Prices must be checked before the report: t3.small on-demand in ap-south-1 is about US$0.0224 per hour [VERIFY], so one 60-second scenario costs about US$0.0004. Running the instance full time is about US$16 per month [VERIFY], plus the EBS volume, the Elastic IP while attached (no charge), CloudFront and data transfer.

### Limits of this experiment (state these in the report)

- One load generator on one laptop over the internet. The server was only 40-55% busy at peak, so the laptop's connection may be limiting throughput and the scale-out gain is probably understated.
- Two of the three services returned empty lists, so `matching` and the Lost & Found part of `campus` were not exercised with realistic data. The only heavy endpoint was the cafeteria menu.
- Reads only, anonymous. No sign-in, writes, photo uploads or notifications were tested.
- Short runs (60 seconds each) and one run per scenario, no repeats. Think times differ between scenarios, so peak is both more users and faster users.
- The Atlas free tier and Nginx were not measured separately. t3 instances are burstable (CPU credits); the CloudWatch CPU credit graph should be screenshotted for the report.

## 3.4 Operational scenarios

### Scenario 1: adding and removing compute (infrastructure change), under load
`docker compose up -d --no-recreate --scale campus=2 --scale matching=2`, then the same peak test, then `--scale campus=1 --scale matching=1`.
Result: scaled out in about 20 s with no downtime (new copies join Nginx within 5 s through Docker DNS), improved campus latency by 38%, scaled in cleanly. Nginx kept serving throughout. Implication: availability is unaffected, cost is unchanged on a single instance, but capacity is bounded by instance memory.

### Scenario 2: service failure and recovery (`campus` killed)
While a poller hit all three services every 200 ms, `docker kill deployment-campus-1` was run.
Result: `core` and `matching` stayed at **100% availability** (178 of 178 polls each). The campus routes returned a 503 with a JSON "briefly unavailable" message from Nginx, not an error page. `campus` was down for **about 49 seconds, until it was started by hand** (`docker start`).
Finding: `docker kill` counts as a manual stop, so the `restart: unless-stopped` policy does not bring the container back; the policy covers crashes, out-of-memory kills and host or Docker restarts. Attempts to stage a genuine crash (SIGABRT, host-level kill) did not terminate the process, so automatic restart after a crash was **not** demonstrated. Do not claim it in the demo without testing it. Implication: failures are contained to one service, but recovery of a stopped service is manual.

### Scenario 3: redeploying one service (update)
`docker compose up -d --build --no-deps --force-recreate matching` while the poller ran.
Result: `matching` returned 503 for **3.3 seconds** (8 polls); `core` (212 of 212) and `campus` (186 of 186) stayed at **100%**. The compose command itself took 2.5 s. This redeploys the same code. A first attempt without `--force-recreate` did nothing, because Docker saw an identical image. For a true version change in the demo, push a small code change and rebuild `matching` only. Implication: updates to one service do not take the whole site down; a single-copy service has a short gap, which two copies behind Nginx would remove.

### Also done earlier today
Full v1.0.0 to v1.1.0 migration on the live server: backup and restore test first (passed), old files kept for rollback in `deployment.v1.0.0`, new containers healthy. One gotcha: Nginx must be restarted after its config changes, because compose does not recreate it.

## Suggested fixes the data points to
Paginate or cache the cafeteria menu (62 KB per request is the cost driver), enable gzip in Nginx, run two `campus` copies by default, and add a healthcheck-based restart for crash recovery.
