// Availability poller for the operational scenarios (Deliverable 3, section 3.4).
// Hits one endpoint per service every 200 ms and reports every outage window per service.
//
//   node poller.mjs --name failure_recovery --duration 60

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1]]);
    return acc;
  }, []),
);
const name = args.name || 'poll';
const duration = Number(args.duration || 60);
const base = args.target || 'https://yournust.duckdns.org';
const every = Number(args.every || 200);

const targets = {
  core: '/api/health',
  campus: '/api/cafeterias/items',
  matching: '/api/projects',
};

const t0 = Date.now();
const log = { core: [], campus: [], matching: [] }; // { t, ok, status }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function poll(svc, path) {
  while (Date.now() - t0 < duration * 1000) {
    const t = (Date.now() - t0) / 1000;
    let status = 0;
    try {
      const res = await fetch(base + path, { signal: AbortSignal.timeout(3000) });
      await res.arrayBuffer();
      status = res.status;
    } catch {
      status = 0;
    }
    log[svc].push({ t, ok: status >= 200 && status < 400, status });
    await sleep(every);
  }
}

console.log(`[${name}] polling ${Object.keys(targets).join(', ')} every ${every}ms for ${duration}s, start ${new Date(t0).toISOString()}`);
await Promise.all(Object.entries(targets).map(([s, p]) => poll(s, p)));

const report = { name, started: new Date(t0).toISOString(), duration_s: duration, services: {} };
for (const [svc, rows] of Object.entries(log)) {
  const outages = [];
  let cur = null;
  for (const r of rows) {
    if (!r.ok && !cur) cur = { from_s: +r.t.toFixed(2), statuses: new Set([r.status]) };
    else if (!r.ok && cur) cur.statuses.add(r.status);
    else if (r.ok && cur) {
      cur.to_s = +r.t.toFixed(2);
      cur.length_s = +(cur.to_s - cur.from_s).toFixed(2);
      cur.statuses = [...cur.statuses];
      outages.push(cur);
      cur = null;
    }
  }
  if (cur) {
    cur.to_s = null;
    cur.length_s = null;
    cur.statuses = [...cur.statuses];
    outages.push(cur);
  }
  report.services[svc] = {
    polls: rows.length,
    failed_polls: rows.filter((r) => !r.ok).length,
    availability_pct: +((rows.filter((r) => r.ok).length / Math.max(1, rows.length)) * 100).toFixed(2),
    outages,
  };
}

const dir = join(dirname(fileURLToPath(import.meta.url)), 'results');
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, `${name}.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
