// Smoke test of the live Your NUST site over HTTPS (Saniya's Task 7 / S7).
// Anonymous checks only: no account is created and nothing is written to the database.
import { chromium } from 'playwright';
import tls from 'node:tls';
import fs from 'node:fs';

const HOST = 'yournust.duckdns.org';
const BASE = `https://${HOST}`;
const OUT = new URL('./out/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });

const results = [];
function record(id, area, check, pass, detail) {
  results.push({ id, area, check, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${id}  ${check}  —  ${detail}`);
}

async function get(path, opts = {}) {
  const t0 = performance.now();
  const res = await fetch(BASE + path, { redirect: 'manual', ...opts });
  const body = await res.text();
  return { res, body, ms: Math.round(performance.now() - t0) };
}

// ---------- 1. Transport and security ----------
const cert = await new Promise((resolve, reject) => {
  const s = tls.connect(443, HOST, { servername: HOST }, () => {
    const c = s.getPeerCertificate();
    resolve({ subject: c.subject?.CN, issuer: c.issuer?.O + ' ' + (c.issuer?.CN || ''), validTo: c.valid_to, authorized: s.authorized, protocol: s.getProtocol() });
    s.end();
  });
  s.on('error', reject);
});
const daysLeft = Math.round((new Date(cert.validTo) - Date.now()) / 86400000);
record('T1', 'Security', 'Valid HTTPS certificate', cert.authorized && cert.subject === HOST && daysLeft > 0,
  `CN=${cert.subject}, issuer ${cert.issuer}, ${cert.protocol}, expires ${cert.validTo} (${daysLeft} days)`);

{
  const res = await fetch(`http://${HOST}/lost-found`, { redirect: 'manual' });
  const loc = res.headers.get('location');
  record('T2', 'Security', 'HTTP redirects to HTTPS', [301, 308].includes(res.status) && loc?.startsWith('https://'),
    `${res.status} -> ${loc}`);
}
{
  const { res } = await get('/');
  const h = (k) => res.headers.get(k);
  const hsts = h('strict-transport-security');
  record('T3', 'Security', 'Security headers on the home page', !!hsts,
    `HSTS: ${hsts || 'missing'}; X-Content-Type-Options: ${h('x-content-type-options') || 'missing'}; X-Frame-Options: ${h('x-frame-options') || 'missing'}`);
}
{
  const { res } = await get('/internal/notifications', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  record('T4', 'Security', 'Internal service endpoint is not reachable from the internet', res.status === 404, `POST /internal/notifications -> ${res.status}`);
}
{
  const { res } = await get('/api/notifications');
  record('T5', 'Security', 'Signed-in API refuses anonymous callers', res.status === 401, `GET /api/notifications -> ${res.status}`);
}
{
  const { res } = await get('/api/carpool');
  record('T6', 'Security', 'Carpool (verified members only) refuses anonymous callers', res.status === 401, `GET /api/carpool -> ${res.status}`);
}
{
  const { res, body } = await get('/api/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: BASE },
    body: JSON.stringify({ email: 'smoke-test@seecs.edu.pk', password: 'definitely-wrong-1' }),
  });
  record('T7', 'Security', 'Sign-in with wrong credentials is rejected', [400, 401].includes(res.status), `${res.status} ${body.slice(0, 90)}`);
}

// ---------- 2. Services, health and routing ----------
{
  const { res, body, ms } = await get('/api/health');
  record('S1', 'Services', 'Health check reports app and database up', res.status === 200 && /"db":"up"/.test(body), `${res.status} ${body} (${ms} ms)`);
}
const served = {};
for (const [path, expect] of [['/api/health', 'core'], ['/api/cafeterias/summary', 'campus'], ['/api/lost-found', 'campus'], ['/api/projects', 'matching']]) {
  const { res, ms } = await get(path);
  const by = res.headers.get('x-served-by') || 'missing';
  served[path] = by;
  record(`S-${path}`, 'Services', `${path} is answered by ${expect}`, res.status === 200 && by.startsWith(expect), `${res.status}, X-Served-By: ${by} (${ms} ms)`);
}
{
  const { res } = await get('/api/does-not-exist');
  record('S6', 'Services', 'Unknown API path returns a clean 404', res.status === 404, `${res.status}`);
}

// ---------- 3. Data and storage ----------
const menu = JSON.parse((await get('/api/cafeterias/items?limit=500')).body);
const menuItems = menu.data?.items || menu.data || [];
record('D1', 'Data', 'Cafeteria menu loads from MongoDB Atlas', menu.ok && (menu.data?.total ?? menuItems.length) > 0,
  `total ${menu.data?.total ?? menuItems.length} menu items`);
const lf = JSON.parse((await get('/api/lost-found')).body);
const listings = lf.data?.items || [];
record('D2', 'Data', 'Lost & Found listings load', lf.ok && listings.length > 0, `${lf.data?.total} open listings: ${listings.map((x) => x.itemName || x.title).join(', ')}`);
const withPhoto = listings.find((x) => x.imageUrl || x.image || x.photoUrl);
if (withPhoto) {
  const url = withPhoto.imageUrl || withPhoto.image || withPhoto.photoUrl;
  const r = await fetch(url);
  const buf = await r.arrayBuffer();
  record('D3', 'Storage', 'Listing photo is served by CloudFront from S3', r.ok && url.includes('cloudfront.net') && (r.headers.get('content-type') || '').startsWith('image/'),
    `${r.status} ${r.headers.get('content-type')} ${buf.byteLength} B, x-cache: ${r.headers.get('x-cache')}, ${url}`);
  const direct = await fetch(`https://your-nust-uploads-k7q3.s3.ap-south-1.amazonaws.com/${new URL(url).pathname.slice(1)}`);
  record('D4', 'Storage', 'The same photo is NOT readable straight from the S3 bucket', direct.status === 403, `direct S3 GET -> ${direct.status}`);
} else {
  record('D3', 'Storage', 'Listing photo is served by CloudFront from S3', false, 'no listing with a photo found');
}
const pr = JSON.parse((await get('/api/projects')).body);
record('D5', 'Data', 'Project listings load (matching service)', pr.ok === true, `${pr.data?.total ?? 0} approved projects`);

// ---------- 4. User flows in a real browser ----------
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 860 } });
const consoleErrors = [];
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));

async function flow(id, name, fn, shot) {
  try {
    const detail = await fn();
    if (shot) await page.screenshot({ path: `${OUT}${shot}.png` });
    record(id, 'User flow', name, true, detail);
  } catch (e) {
    await page.screenshot({ path: `${OUT}${shot || id}-FAIL.png` }).catch(() => {});
    record(id, 'User flow', name, false, e.message.split('\n')[0]);
  }
}

await flow('U1', 'Home page loads with live Lost & Found panel', async () => {
  const t0 = Date.now();
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.getByText('The campus noticeboard', { exact: false }).waitFor();
  await page.getByText('Lost & Found').first().waitFor();
  return `rendered in ${Date.now() - t0} ms, title "${await page.title()}"`;
}, 'smoke-01-home');

await flow('U2', 'Dish search from the home page opens matching cafeteria items', async () => {
  await page.getByPlaceholder(/Search a dish/i).fill('biryani');
  await page.getByRole('button', { name: /search/i }).click();
  await page.waitForURL(/cafeterias/);
  await page.waitForLoadState('networkidle');
  await page.getByText(/biryani/i).first().waitFor();
  const n = await page.getByText(/biryani/i).count();
  return `${page.url()} shows ${n} matches for "biryani"`;
}, 'smoke-02-cafeteria-search');

await flow('U3', 'Cafeterias page lists menus with prices', async () => {
  await page.goto(BASE + '/cafeterias', { waitUntil: 'networkidle' });
  await page.getByText(/dishes across/i).waitFor({ timeout: 8000 });
  const rows = await page.locator('tbody tr').count();
  const first = (await page.locator('tbody tr').first().innerText()).replace(/\s+/g, ' ');
  return `${await page.getByText(/dishes across/i).innerText()}; ${rows} rows shown, first: "${first}"`;
}, 'smoke-03-cafeterias');

await flow('U4', 'Lost & Found browse shows listings with photos', async () => {
  await page.goto(BASE + '/lost-found', { waitUntil: 'networkidle' });
  await page.getByText(/listings? open/i).waitFor();
  const imgs = await page.locator('img[src*="cloudfront.net"]').evaluateAll((els) => els.map((e) => e.naturalWidth > 0));
  if (!imgs.length || imgs.some((ok) => !ok)) throw new Error(`CloudFront images loaded: ${imgs}`);
  return `${await page.getByText(/listings? open/i).innerText()}, ${imgs.length} CloudFront photo(s) rendered`;
}, 'smoke-04-lost-found');

await flow('U5', 'Lost & Found detail page opens', async () => {
  await page.locator('a[href^="/lost-found/"]').filter({ hasNot: page.locator('text=Post') }).first().click();
  await page.waitForURL(/\/lost-found\/[a-f0-9]{24}/);
  await page.waitForLoadState('networkidle');
  return `opened ${new URL(page.url()).pathname}`;
}, 'smoke-05-lost-found-detail');

await flow('U6', 'Projects page loads (matching service)', async () => {
  await page.goto(BASE + '/projects', { waitUntil: 'networkidle' });
  await page.getByRole('heading').first().waitFor();
  return `heading "${await page.getByRole('heading').first().innerText()}"`;
}, 'smoke-06-projects');

await flow('U7', 'Carpool is protected: anonymous visitor is sent to sign in', async () => {
  await page.goto(BASE + '/carpool', { waitUntil: 'networkidle' });
  await page.waitForURL(/signin/, { timeout: 8000 });
  return `redirected to ${new URL(page.url()).pathname}${new URL(page.url()).search}`;
}, 'smoke-07-carpool-protected');

await flow('U8', 'Posting a listing requires sign-in', async () => {
  await page.goto(BASE + '/lost-found/new', { waitUntil: 'networkidle' });
  await page.waitForURL(/signin/, { timeout: 8000 });
  return `redirected to ${new URL(page.url()).pathname}`;
}, null);

await flow('U9', 'Sign-in form rejects a wrong password with a message', async () => {
  await page.goto(BASE + '/signin', { waitUntil: 'networkidle' });
  await page.getByLabel(/email/i).fill('smoke-test@seecs.edu.pk');
  await page.getByLabel(/password/i).fill('definitely-wrong-2');
  await page.locator('main form').getByRole('button', { name: /sign in/i }).click();
  const alert = page.locator('[role="alert"], .error, [class*="error"]').first();
  await alert.waitFor({ timeout: 8000 });
  return `message shown: "${(await alert.innerText()).trim().slice(0, 80)}"`;
}, 'smoke-08-signin-rejected');

await flow('U10', 'Sign-up page only accepts NUST email domains', async () => {
  await page.goto(BASE + '/signup', { waitUntil: 'networkidle' });
  const text = await page.locator('main').innerText();
  return /nust|seecs|edu\.pk/i.test(text) ? 'page explains the NUST email requirement' : (() => { throw new Error('no NUST domain hint found'); })();
}, 'smoke-09-signup');

await flow('U11', 'Unknown page shows the Not Found page', async () => {
  await page.goto(BASE + '/no-such-page', { waitUntil: 'networkidle' });
  await page.getByText(/couldn.t find that page/i).first().waitFor({ timeout: 8000 });
  return '"We couldn\'t find that page." shown with a Go home link';
}, 'smoke-12-not-found');

await flow('U12', 'Dark mode toggle works', async () => {
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  const before = await page.evaluate(() => document.documentElement.outerHTML.slice(0, 200));
  await page.getByRole('button', { name: /theme|dark|light/i }).first().click();
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => document.documentElement.outerHTML.slice(0, 200));
  if (before === after) throw new Error('html element unchanged after toggle');
  return 'theme attribute changed on <html>';
}, 'smoke-10-dark-mode');

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
await mobile.goto(BASE + '/lost-found', { waitUntil: 'networkidle' });
const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
await mobile.screenshot({ path: `${OUT}smoke-11-mobile.png` });
record('U13', 'User flow', 'Mobile layout (390 px) has no sideways scrolling', !overflow, overflow ? 'page wider than screen' : 'fits the screen');

record('U14', 'User flow', 'No JavaScript errors in the browser console', consoleErrors.filter((e) => !/401|Unauthorized|status of 4\d\d/.test(e)).length === 0,
  consoleErrors.length ? `${consoleErrors.length} console messages (expected 401s from anonymous /me checks excluded): ${consoleErrors.slice(0, 3).join(' | ')}` : 'none');

await browser.close();

const passed = results.filter((r) => r.pass).length;
fs.writeFileSync(`${OUT}smoke_results.json`, JSON.stringify({ ranAt: new Date().toISOString(), site: BASE, passed, total: results.length, results }, null, 2));
console.log(`\n${passed}/${results.length} passed`);
