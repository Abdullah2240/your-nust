import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestDb, stopTestDb, clearDb, createUser, createAdmin, agentFor } from './helpers.js';
import { Notification } from '../src/modules/notifications/notification.model.js';

before(startTestDb);
after(stopTestDb);
beforeEach(clearDb);

const PROJECT = { title: 'Solar car telemetry', description: 'A dashboard for the solar car team, with live data.', skills: ['React'], department: 'SEECS', teamSize: 4 };

async function setup() {
  const [member, reviewer, admin] = [await createUser(), await createUser({ role: 'reviewer' }), await createAdmin()];
  const [m, r] = [await agentFor(member), await agentFor(reviewer)];
  const made = await m.post('/api/projects').send(PROJECT);
  assert.equal(made.status, 201);
  return { member, reviewer, admin, m, r, id: made.body.data.id };
}

test('a reviewer is told about a new project, can open it and can approve it', async () => {
  const { reviewer, r, id } = await setup();
  assert.equal(await Notification.countDocuments({ user: reviewer._id, link: '/admin/project-approvals' }), 1);
  assert.equal((await r.get('/api/projects/admin/pending')).body.data.total, 1);
  assert.equal((await r.get(`/api/projects/${id}`)).status, 200);
  assert.equal((await r.patch(`/api/projects/${id}/approval`).send({ decision: 'approved' })).status, 200);
});

test('a report reaches reviewers and admins, and a reviewer can remove the post', async () => {
  const { reviewer, admin, r, id } = await setup();
  await r.patch(`/api/projects/${id}/approval`).send({ decision: 'approved' });
  const reporter = await agentFor(await createUser());
  const report = await reporter.post('/api/reports').send({ targetType: 'project', targetId: id, reason: 'spam' });
  assert.equal(report.status, 201);
  for (const user of [reviewer, admin]) assert.equal(await Notification.countDocuments({ user: user._id, link: '/admin/reports' }), 1);
  assert.equal((await r.get('/api/admin/reports')).body.data.total, 1);
  assert.equal((await r.patch(`/api/admin/reports/${report.body.data.id}`).send({ action: 'remove' })).status, 200);
  assert.equal((await reporter.get(`/api/projects/${id}`)).status, 404);
});

test('a reviewer has no other admin rights', async () => {
  const { member, r } = await setup();
  for (const path of ['/api/admin/stats', '/api/admin/users', '/api/admin/domains', '/api/carpool/admin/pending']) assert.equal((await r.get(path)).status, 403, path);
  assert.equal((await r.patch(`/api/admin/users/${member._id}/role`).send({ role: 'admin' })).status, 403);
  assert.equal((await r.post('/api/cafeterias/items').send({})).status, 403);
  assert.equal((await r.post('/api/admin/domains').send({ domain: 'example.com' })).status, 403);
});
