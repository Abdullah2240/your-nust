// Load generator for the Your NUST workload experiment (Deliverable 3, section 3.3).
// No dependencies: uses Node's built-in fetch.
//
//   node loadtest.mjs --name low --vus 5 --duration 60 --think 1000
//   node loadtest.mjs --name peak --vus 100 --duration 60 --think 300 --mix matching
//
// Each virtual user loops: pick an endpoint, request it, read the whole body, wait for the think time.
// Only anonymous GET requests are used, so the test writes nothing to the database.

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1]]);
    return acc;
  }, []),
);

const name = args.name || 'run';
const vus = Number(args.vus || 5);
const duration = Number(args.duration || 60);
const think = Number(args.think || 1000);
const mix = args.mix || 'all';
const base = args.target || 'https://yournust.duckdns.org';

// Weighted endpoint mixes. "all" is the normal browsing pattern; "matching" isolates one service.
const MIXES = {
  all: [
    { path: '/api/cafeterias/items', weight: 35 },
    { path: '/api/lost-found', weight: 25 },
    { path: '/api/projects', weight: 25 },
    { path: '/', weight: 15 },
  ],
  matching: [{ path: '/api/projects', weight: 100 }],
};
const endpoints = MIXES[mix];
if (!endpoints) throw new Error(`unknown mix ${mix}`);
const totalWeight = endpoints.reduce((s, e) => s + e.weight, 0);
const pick = () => {
  let r = Math.random() * totalWeight;
  for (const e of endpoints) if ((r -= e.weight) < 0) return e.path;
  return endpoints[0].path;
};

const samples = []; // { t (s since start), ms, status, svc, path }
const startedAt = Date.now();
const endAt = startedAt + duration * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function user(i) {
  // Spread the start over the first 5 seconds so the whole crowd does not arrive in the same instant.
  await sleep((i / vus) * 5000);
  while (Date.now() < endAt) {
    const path = pick();
    const t0 = performance.now();
    let status = 0;
    let svc = '-';
    try {
      const res = await fetch(base + path, { headers: { accept: 'application/json' } });
      await res.arrayBuffer();
      status = res.status;
      svc = (res.headers.get('x-served-by') || '-').split('@')[0];
    } catch {
      status = 0; // network error or timeout
    }
    samples.push({ t: (Date.now() - startedAt) / 1000, ms: performance.now() - t0, status, svc, path });
    await sleep(think * (0.7 + Math.random() * 0.6));
  }
}

console.log(`[${name}] ${vus} users, ${duration}s, think ${think}ms, mix ${mix}, target ${base}`);
const startIso = new Date(startedAt).toISOString();
await Promise.all(Array.from({ length: vus }, (_, i) => user(i)));
const endIso = new Date().toISOString();

const pct = (arr, p) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};
const ok = samples.filter((s) => s.status >= 200 && s.status < 400);
const bad = samples.length - ok.length;
const lat = ok.map((s) => s.ms);
const secs = (Date.now() - startedAt) / 1000;

const bySvc = {};
for (const s of samples) {
  const b = (bySvc[s.svc] ||= { requests: 0, errors: 0, ms: [] });
  b.requests++;
  if (s.status < 200 || s.status >= 400) b.errors++;
  else b.ms.push(s.ms);
}
for (const k of Object.keys(bySvc)) {
  const b = bySvc[k];
  bySvc[k] = { requests: b.requests, errors: b.errors, p50_ms: +pct(b.ms, 50).toFixed(1), p95_ms: +pct(b.ms, 95).toFixed(1) };
}

const timeline = [];
for (let s = 0; s < Math.ceil(secs); s++) {
  const w = samples.filter((x) => x.t >= s && x.t < s + 1);
  const wl = w.filter((x) => x.status >= 200 && x.status < 400).map((x) => x.ms);
  timeline.push({ second: s, requests: w.length, errors: w.length - wl.length, mean_ms: wl.length ? +(wl.reduce((a, b) => a + b, 0) / wl.length).toFixed(1) : 0 });
}

const summary = {
  name,
  vus,
  duration_s: duration,
  think_ms: think,
  mix,
  started: startIso,
  ended: endIso,
  requests: samples.length,
  errors: bad,
  error_rate_pct: +((bad / Math.max(1, samples.length)) * 100).toFixed(2),
  throughput_rps: +(samples.length / secs).toFixed(1),
  mean_ms: +(lat.reduce((a, b) => a + b, 0) / Math.max(1, lat.length)).toFixed(1),
  p50_ms: +pct(lat, 50).toFixed(1),
  p95_ms: +pct(lat, 95).toFixed(1),
  p99_ms: +pct(lat, 99).toFixed(1),
  max_ms: +Math.max(0, ...lat).toFixed(1),
  by_service: bySvc,
  timeline,
};

const dir = join(dirname(fileURLToPath(import.meta.url)), 'results');
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, `${name}.json`), JSON.stringify(summary, null, 2));

const { timeline: _t, ...printable } = summary;
console.log(JSON.stringify(printable, null, 2));
