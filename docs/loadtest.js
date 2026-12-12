// Load test for the Deliverable 3 experiment (Saniya, Task 5).
//
// Run it from a laptop, never from the server — a test running on the instance competes with the
// app for the same CPU and the measurements become meaningless.
//
//   k6 run -e BASE_URL=https://yournust.duckdns.org -e SCENARIO=low    docs/loadtest.js
//   k6 run -e BASE_URL=https://yournust.duckdns.org -e SCENARIO=normal docs/loadtest.js
//   k6 run -e BASE_URL=https://yournust.duckdns.org -e SCENARIO=peak   docs/loadtest.js
//
// Wait 5 minutes between runs so the CloudWatch graphs separate cleanly, and agree the timing with
// Abdullah first so nobody deploys mid-run.
//
// Only public GET endpoints are touched: no sign-in rate limits are tripped and no junk data is
// created. Nothing here writes to the database.

import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE_URL;
if (!BASE) throw new Error('Set BASE_URL, e.g. -e BASE_URL=https://yournust.duckdns.org');

const SCENARIOS = {
  low: { vus: 5, duration: '3m' },
  normal: { vus: 25, duration: '3m' },
  peak: { vus: 100, duration: '3m' },
};

const SCENARIO = __ENV.SCENARIO || 'low';
if (!SCENARIOS[SCENARIO]) {
  throw new Error(`SCENARIO must be one of: ${Object.keys(SCENARIOS).join(', ')}`);
}

export const options = {
  ...SCENARIOS[SCENARIO],
  // Recorded in the summary so each run is self-describing in the screenshots.
  tags: { scenario: SCENARIO },
  // These are the report's success criteria, not hard limits — k6 exits non-zero if one fails,
  // which is a result worth reporting rather than a problem to hide.
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<2000'],
  },
};

// name is used as a metric tag so the summary breaks down per endpoint, which is what fills the
// results table. Without the tag every endpoint lands in one average and the slow one is invisible.
const PATHS = [
  { name: 'home', path: '/' },
  { name: 'health', path: '/api/health' },
  { name: 'cafeteria_items', path: '/api/cafeterias/items' },
  { name: 'lost_found', path: '/api/lost-found' },
];

export default function () {
  for (const { name, path } of PATHS) {
    const res = http.get(BASE + path, { tags: { endpoint: name } });
    check(res, {
      'status 200': (r) => r.status === 200,
      'body not empty': (r) => r.body && r.body.length > 0,
    });
  }
  sleep(1);
}

// ---------------------------------------------------------------------------
// Reading the results — what to copy into the table in Saniya_Tasks.md
//
//   Requests processed      http_reqs            (count, and the per-second figure beside it)
//   Response time avg / p95 http_req_duration    (avg= and p(95)=)
//   Throughput              http_reqs per second
//   Error rate              http_req_failed      (as a percentage)
//   CPU / memory            CloudWatch, for the same clock window as the run
//   Containers / instances  docker compose ps on the server (one instance throughout)
//
// Two things to expect and to write up honestly rather than explain away:
//
// 1. The Atlas free tier allows about 100 database operations per second and throttles above that,
//    so the peak run is expected to hit a database ceiling, not a server ceiling. Note the moment
//    response times jump — that inflection is the finding.
//
// 2. As of 2026-12-12 /api/lost-found returns an EMPTY list on the live site (total: 0), so it is
//    by far the cheapest response here and makes the averages look better than real use would.
//    Either post real listings through the site before the final run, or state in the report that
//    this endpoint was measured against an empty collection.
// ---------------------------------------------------------------------------
