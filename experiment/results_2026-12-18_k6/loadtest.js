// Load test for the Deliverable 3 experiment (Saniya, Task 5).
//
// This is the SECOND set of measurements. The first set is Abdullah's, in
// `experiment/EXPERIMENT_RESULTS.md`, run on 2026-12-13 against v1.1.0 with a hand-written Node
// generator (`experiment/loadtest.mjs`). This one uses k6 — a different tool, same workload — so the
// two can be compared.
//
// Deliberately kept the same as his run, so the numbers line up:
//   * the request mix (35 / 25 / 25 / 15)
//   * the virtual-user counts (5 / 25 / 100)
//   * the think times (1.0s, 1.0s, 0.3s)
//
// Deliberately different, to address two limitations he lists in his own write-up:
//   * 3-minute runs instead of 60 seconds — his "short runs, one run per scenario" caveat
//   * per-service tagging, so campus / matching / core latency can be reported separately
//
// Run it from a laptop, never from the server — a generator on the instance competes with the
// services for the same 2 vCPUs and the measurements stop meaning anything.
//
//   k6 run -e BASE_URL=https://yournust.duckdns.org -e SCENARIO=low    docs/loadtest.js
//   k6 run -e BASE_URL=https://yournust.duckdns.org -e SCENARIO=normal docs/loadtest.js
//   k6 run -e BASE_URL=https://yournust.duckdns.org -e SCENARIO=peak   docs/loadtest.js
//
// Wait 5 minutes between runs so the CloudWatch graphs separate cleanly, and agree the window with
// Abdullah first so nobody deploys mid-run.
//
// Anonymous GETs only: no sign-in limits are tripped and nothing is written to the database.

import http from 'k6/http';
import { check, sleep, fail } from 'k6';

const BASE = __ENV.BASE_URL;
if (!BASE) throw new Error('Set BASE_URL, e.g. -e BASE_URL=https://yournust.duckdns.org');

const SCENARIOS = {
  low: { vus: 5, duration: '3m', think: 1.0 },
  normal: { vus: 25, duration: '3m', think: 1.0 },
  peak: { vus: 100, duration: '3m', think: 0.3 },
};

const SCENARIO = __ENV.SCENARIO || 'low';
if (!SCENARIOS[SCENARIO]) {
  throw new Error(`SCENARIO must be one of: ${Object.keys(SCENARIOS).join(', ')}`);
}

const { vus, duration, think } = SCENARIOS[SCENARIO];

export const options = {
  vus,
  duration,
  tags: { scenario: SCENARIO },
  // Success criteria for the report, not hard limits. k6 exits non-zero if one fails, which is a
  // result worth reporting rather than a problem to hide — his peak run already showed p(95) above
  // 2s, so expect this to flag at peak.
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<2000'],
  },
};

// Same mix as the first experiment. `weight` is a percentage and the four must total 100.
// `service` is which container answers the path — nginx routes /api/cafeterias and /api/lost-found
// to campus, /api/projects to matching, and everything else to core.
const MIX = [
  { weight: 35, service: 'campus', name: 'cafeteria_items', path: '/api/cafeterias/items' },
  { weight: 25, service: 'campus', name: 'lost_found', path: '/api/lost-found' },
  { weight: 25, service: 'matching', name: 'projects', path: '/api/projects' },
  { weight: 15, service: 'core', name: 'home', path: '/' },
];

// Cumulative weights, built once, so pick() is a single comparison per request.
const CUMULATIVE = [];
MIX.reduce((sum, entry) => {
  const total = sum + entry.weight;
  CUMULATIVE.push({ ...entry, upTo: total });
  return total;
}, 0);
const TOTAL_WEIGHT = CUMULATIVE[CUMULATIVE.length - 1].upTo;

function pick() {
  const roll = Math.random() * TOTAL_WEIGHT;
  return CUMULATIVE.find((entry) => roll < entry.upTo);
}

// Fail fast rather than spending three minutes measuring a site that is already down.
export function setup() {
  const res = http.get(`${BASE}/api/health`);
  if (res.status !== 200) {
    fail(`/api/health returned ${res.status} before the run started — check the site first`);
  }
}

export default function () {
  const { path, name, service } = pick();
  const res = http.get(BASE + path, { tags: { endpoint: name, service } });
  check(res, {
    'status 200': (r) => r.status === 200,
    'body not empty': (r) => r.body && r.body.length > 0,
  });
  sleep(think);
}

// ---------------------------------------------------------------------------
// Filling in the results table in Saniya_Tasks.md
//
//   Requests processed      http_reqs             (count, and the per-second figure beside it)
//   Throughput              http_reqs per second
//   Response time avg / p95 http_req_duration     (avg= and p(95)=)
//   Error rate              http_req_failed       (as a percentage)
//   CPU / memory            CloudWatch, same clock window as the run
//   Containers / instances  docker compose ps on the server
//
// For the per-service breakdown — the interesting part, since campus was the bottleneck last time —
// add `--summary-trend-stats="avg,med,p(95),p(99),max"` and read http_req_duration grouped by the
// `service` tag, or export with `--out json=results.json` and group on it afterwards.
//
// Baseline to compare against (idle, 2026-12-14, from CWAgent): memory ~37% of 2 GB (~740 MB),
// disk `/` ~30.4%. Abdullah's v1.1.0 peak reached 37.2% average CPU and 1,019 MB.
//
// Three things to expect, and to report honestly rather than explain away:
//
// 1. `campus` is the known bottleneck. /api/cafeterias/items returns ~62 KB (328 menu items) and one
//    Node process is a single thread, so it saturates one core while the 2-core host is only ~40%
//    busy. Expect campus p(95) far above the other two services.
//
// 2. The Atlas free tier allows about 100 database operations per second and throttles above that.
//    Note the moment response times jump — that inflection is the finding.
//
// 3. /api/lost-found and /api/projects return nearly empty lists (2 listings as of 2026-12-14), so
//    they are far cheaper than the cafeteria menu and flatter the averages. Say so in the report:
//    it is the same limitation the first experiment recorded.
// ---------------------------------------------------------------------------
