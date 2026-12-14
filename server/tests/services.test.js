// The app can run as one process or as three services (SERVICE=core | campus | matching).
import { after, afterEach, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { agentFor, clearDb, createAdmin, createUser, request, startTestDb, stopTestDb } from './helpers.js';
import { insertPost, insertProject } from './fixtures.js';
import { createApp } from '../src/app.js';
import { checkServiceConfig, env } from '../src/config/env.js';
import { Notification } from '../src/modules/notifications/notification.model.js';
import { notify, notifyAdmins } from '../src/modules/notifications/notify.js';

const TOKEN = 'test-internal-token';
const original = { service: env.service, coreUrl: env.coreUrl, internalToken: env.internalToken, campusUrl: env.campusUrl, matchingUrl: env.matchingUrl };
env.internalToken = TOKEN;

const core = createApp({ service: 'core' });
const campus = createApp({ service: 'campus' });
const matching = createApp({ service: 'matching' });
let coreServer;
let coreUrl;

before(async () => {
  await startTestDb();
  coreServer = core.listen(0, '127.0.0.1');
  await new Promise((resolve) => coreServer.once('listening', resolve));
  coreUrl = `http://127.0.0.1:${coreServer.address().port}`;
});
after(async () => {
  await new Promise((resolve) => coreServer.close(resolve));
  Object.assign(env, original);
  await stopTestDb();
});
beforeEach(clearDb);
afterEach(() => Object.assign(env, { ...original, internalToken: TOKEN }));

// notify() decides where to write from env, so this makes it behave as it does inside matching.
const runAsMatching = (url = coreUrl) => Object.assign(env, { service: 'matching', coreUrl: url });

async function quietly(fn) {
  const logged = [];
  const error = console.error;
  console.error = (...args) => logged.push(args.join(' '));
  try {
    await fn();
  } finally {
    console.error = error;
  }
  return logged.join('\n');
}

const PATHS = {
  core: ['/api/auth/me', '/api/notifications', '/api/admin/stats'],
  campus: ['/api/cafeterias/items', '/api/lost-found'],
  matching: ['/api/projects', '/api/carpool', '/api/requests/incoming'],
};
const apps = { core, campus, matching };

for (const [name, app] of Object.entries(apps)) {
  test(`${name} answers its own paths and no others`, async () => {
    for (const [owner, paths] of Object.entries(PATHS)) {
      for (const path of paths) {
        const res = await request(app).get(path);
        const missing = res.status === 404 && /^No route for/.test(res.body.error?.message ?? '');
        assert.equal(missing, owner !== name, `${name} ${path} gave ${res.status}`);
      }
    }
  });

  test(`${name} has a health check and names itself in X-Served-By`, async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.match(res.headers['x-served-by'], new RegExp(`^${name}@.+`));
  });
}

test('with no SERVICE one process answers every path', async () => {
  const app = createApp({ service: '' });
  for (const path of Object.values(PATHS).flat()) {
    const res = await request(app).get(path);
    assert.doesNotMatch(res.body.error?.message ?? '', /^No route for/, path);
  }
});

test('every service knows every model, so lookups across services keep working', () => {
  for (const name of ['User', 'Notification', 'Report', 'AllowedDomain', 'MenuItem', 'LostItem', 'Project', 'Ride', 'InterestRequest']) {
    assert.ok(mongoose.models[name], name);
  }
});

test('SERVICE must be a known name', () => {
  for (const SERVICE of [undefined, '', 'core', 'campus', 'matching']) {
    assert.doesNotThrow(() => checkServiceConfig({
      SERVICE, INTERNAL_TOKEN: 't', CORE_URL: 'http://core:5000', CAMPUS_URL: 'http://campus:5000', MATCHING_URL: 'http://matching:5000',
    }));
  }
  assert.throws(() => checkServiceConfig({ SERVICE: 'matchin' }), /SERVICE must be one of core, campus, matching/);
});

test('every service refuses to start without the settings it needs to talk to the others', () => {
  assert.throws(() => checkServiceConfig({ SERVICE: 'core' }), /SERVICE=core needs INTERNAL_TOKEN and CAMPUS_URL and MATCHING_URL/);
  assert.throws(() => checkServiceConfig({ SERVICE: 'matching' }), /SERVICE=matching needs INTERNAL_TOKEN and CORE_URL/);
  assert.throws(() => checkServiceConfig({ SERVICE: 'campus' }), /SERVICE=campus needs INTERNAL_TOKEN/);
  assert.doesNotThrow(() => checkServiceConfig({ SERVICE: 'campus', INTERNAL_TOKEN: 't' }));
});

test('the internal endpoint rejects a missing or wrong token and saves nothing', async () => {
  const user = await createUser();
  const body = { to: 'user', userId: String(user._id), type: 'request_new', title: 'T' };
  assert.equal((await request(core).post('/internal/notifications').send(body)).status, 403);
  assert.equal((await request(core).post('/internal/notifications').set('X-Internal-Token', 'wrong').send(body)).status, 403);
  assert.equal(await Notification.countDocuments(), 0);
});

test('an empty server token never matches an empty header', async () => {
  env.internalToken = '';
  const res = await request(core).post('/internal/notifications').set('X-Internal-Token', '').send({ to: 'admins', type: 'admin_queue', title: 'T' });
  assert.equal(res.status, 403);
});

test('the internal endpoint exists only in core', async () => {
  for (const app of [campus, matching, createApp({ service: '' })]) {
    const res = await request(app).post('/internal/notifications').set('X-Internal-Token', TOKEN).send({ to: 'admins', type: 'admin_queue', title: 'T' });
    assert.equal(res.status, 404);
  }
});

test('the internal endpoint checks its input', async () => {
  const post = (body) => request(core).post('/internal/notifications').set('X-Internal-Token', TOKEN).send(body);
  assert.equal((await post({ to: 'user', type: 'request_new', title: 'no user id' })).status, 400);
  assert.equal((await post({ to: 'everyone', type: 'request_new', title: 'T' })).status, 400);
  assert.equal((await post({ to: 'admins', type: 'not-a-type', title: 'T' })).status, 400);
});

test('in matching, notify and notifyAdmins go through core', async () => {
  const user = await createUser();
  await createAdmin();
  await createAdmin();
  runAsMatching();
  await notify({ userId: user._id, type: 'request_new', title: 'Hello', body: 'B', link: '/x' });
  await notifyAdmins({ type: 'admin_queue', title: 'Queue' });
  const saved = await Notification.findOne({ user: user._id });
  assert.deepEqual([saved.type, saved.title, saved.body, saved.link], ['request_new', 'Hello', 'B', '/x']);
  assert.equal(await Notification.countDocuments({ type: 'admin_queue' }), 2);
});

test('in matching, a refused notification is logged and does not throw', async () => {
  const user = await createUser();
  const refusing = http.createServer((_req, res) => res.writeHead(403).end()).listen(0, '127.0.0.1');
  await new Promise((resolve) => refusing.once('listening', resolve));
  runAsMatching(`http://127.0.0.1:${refusing.address().port}`);
  const log = await quietly(() => notify({ userId: user._id, type: 'request_new', title: 'T' }));
  refusing.close();
  assert.match(log, /notify\(\) failed: core answered 403/);
});

test('a member request made in matching reaches the owner, read from core', async () => {
  const owner = await createUser();
  const member = await createUser();
  const targetId = await insertProject({ owner: owner._id, title: 'Robot arm', status: 'Open', teamSize: 4, currentMembers: 1 });
  const { headers } = await request(core).post('/api/auth/login').send({ email: member.email, password: 'Password123!' });
  runAsMatching();
  const res = await request(matching).post('/api/requests').set('Cookie', headers['set-cookie'])
    .send({ targetType: 'project', targetId: String(targetId), message: 'I would like to join your team please.' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const ownerAgent = await agentFor(owner, core);
  const list = await ownerAgent.get('/api/notifications');
  assert.equal(list.body.data.total, 1);
  assert.match(list.body.data.items[0].title, /Robot arm/);
});

test('a request still succeeds while core is down', async () => {
  const owner = await createUser();
  const member = await createUser();
  const targetId = await insertProject({ owner: owner._id, title: 'Robot arm', status: 'Open', teamSize: 4, currentMembers: 1 });
  const { headers } = await request(core).post('/api/auth/login').send({ email: member.email, password: 'Password123!' });
  runAsMatching('http://127.0.0.1:1');
  let res;
  const log = await quietly(async () => {
    res = await request(matching).post('/api/requests').set('Cookie', headers['set-cookie'])
      .send({ targetType: 'project', targetId: String(targetId), message: 'I would like to join your team please.' });
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.match(log, /notify\(\) failed/);
});

test('core can still count and report posts that belong to other services', async () => {
  const owner = await createUser();
  const targetId = await insertPost('LostItem', 'title', { owner: owner._id, title: 'Blue bottle', status: 'Open' });
  const admin = await agentFor(await createAdmin(), core);
  assert.equal((await admin.get('/api/admin/stats')).body.data.lostOpen, 1);
  const reporter = await agentFor(await createUser(), core);
  const res = await reporter.post('/api/reports').send({ targetType: 'lostfound', targetId: String(targetId), reason: 'spam' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
});

// ---- core asks campus and matching for their counts instead of reading their collections ----

const asking = (url) => ({ get: (path) => request(url).get(path) });

test('campus and matching each answer their own counts, only with the token', async () => {
  const owner = await createUser();
  await insertPost('LostItem', 'title', { owner: owner._id, title: 'Blue bottle', status: 'Open' });
  await insertProject({ owner: owner._id, title: 'Robot arm', status: 'Open', teamSize: 4, currentMembers: 1, approval: 'pending' });

  for (const app of [campus, matching]) {
    assert.equal((await request(app).get('/internal/counts')).status, 403);
    assert.equal((await request(app).get('/internal/counts').set('X-Internal-Token', 'wrong')).status, 403);
  }
  const fromCampus = await request(campus).get('/internal/counts').set('X-Internal-Token', TOKEN);
  assert.equal(fromCampus.status, 200);
  assert.deepEqual(fromCampus.body.data, { lostOpen: 1, menuItems: 0 });
  const fromMatching = await request(matching).get('/internal/counts').set('X-Internal-Token', TOKEN);
  assert.equal(fromMatching.status, 200);
  assert.deepEqual(fromMatching.body.data, { pendingProjects: 1, pendingRides: 0 });
});

test('the counts endpoint exists only in campus and matching', async () => {
  for (const app of [core, createApp({ service: '' })]) {
    const res = await request(app).get('/internal/counts').set('X-Internal-Token', TOKEN);
    assert.equal(res.status, 404);
  }
});

function fakeService(data) {
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, data }));
  }).listen(0, '127.0.0.1');
  return new Promise((resolve) => server.once('listening', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` })));
}

test('with the service addresses set, core takes those counts from campus and matching, not from its own database', async () => {
  const campusFake = await fakeService({ lostOpen: 7, menuItems: 328 });
  const matchingFake = await fakeService({ pendingProjects: 3, pendingRides: 2 });
  Object.assign(env, { campusUrl: campusFake.url, matchingUrl: matchingFake.url });
  const admin = await agentFor(await createAdmin(), core);
  const res = await admin.get('/api/admin/stats');
  campusFake.server.close();
  matchingFake.server.close();
  assert.equal(res.status, 200);
  assert.deepEqual(
    [res.body.data.lostOpen, res.body.data.menuItems, res.body.data.pendingProjects, res.body.data.pendingRides],
    [7, 328, 3, 2],
  );
  assert.equal(res.body.data.users, 1);
  assert.equal(res.body.data.unavailable, undefined);
});

test('if campus is down, core still answers and marks its figures unavailable', async () => {
  const matchingFake = await fakeService({ pendingProjects: 3, pendingRides: 2 });
  Object.assign(env, { campusUrl: 'http://127.0.0.1:1', matchingUrl: matchingFake.url });
  const admin = await agentFor(await createAdmin(), core);
  let res;
  const log = await quietly(async () => { res = await admin.get('/api/admin/stats'); });
  matchingFake.server.close();
  assert.equal(res.status, 200);
  assert.equal(res.body.data.lostOpen, null);
  assert.equal(res.body.data.menuItems, null);
  assert.deepEqual([res.body.data.pendingProjects, res.body.data.pendingRides], [3, 2]);
  assert.deepEqual(res.body.data.unavailable.sort(), ['lostOpen', 'menuItems']);
  assert.match(log, /stats: campus unavailable/);
});

test('core stats reach the real campus and matching apps end to end', async () => {
  const owner = await createUser();
  await insertPost('LostItem', 'title', { owner: owner._id, title: 'Blue bottle', status: 'Open' });
  const campusServer = campus.listen(0, '127.0.0.1');
  const matchingServer = matching.listen(0, '127.0.0.1');
  await Promise.all([campusServer, matchingServer].map((s) => new Promise((r) => s.once('listening', r))));
  Object.assign(env, {
    campusUrl: `http://127.0.0.1:${campusServer.address().port}`,
    matchingUrl: `http://127.0.0.1:${matchingServer.address().port}`,
  });
  const admin = await agentFor(await createAdmin(), core);
  const res = await admin.get('/api/admin/stats');
  await Promise.all([campusServer, matchingServer].map((s) => new Promise((r) => s.close(r))));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.data.lostOpen, 1);
  assert.equal(res.body.data.unavailable, undefined);
});
