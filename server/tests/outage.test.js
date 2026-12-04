// What the API does while the database is unreachable.
import { after, before, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { app, request, startTestDb, stopTestDb, clearDb, createUser, agentFor } from './helpers.js';
import { User } from '../src/modules/users/user.model.js';

before(startTestDb);
after(stopTestDb);
beforeEach(clearDb);

function serverSelectionError() {
  const err = new Error('connect ECONNREFUSED 127.0.0.1:27017');
  err.name = 'MongoServerSelectionError';
  return err;
}

test('a signed-in request during a database outage gets 503, not 401', async () => {
  const agent = await agentFor(await createUser());
  const down = mock.method(User, 'findById', () => { throw serverSelectionError(); });
  const res = await agent.get('/api/auth/me');
  down.mock.restore();
  assert.equal(res.status, 503);
  assert.equal(res.body.error.code, 'UNAVAILABLE');
});

test('a bad cookie with the database up is still a guest', async () => {
  const res = await request(app).get('/api/auth/me').set('Cookie', 'yn_token=garbage');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.user, null);
});

test('health reports the database', async () => {
  Object.defineProperty(mongoose.connection, 'readyState', { value: 0, configurable: true });
  const down = await request(app).get('/api/health');
  delete mongoose.connection.readyState;
  assert.equal(down.status, 503);
  assert.equal(down.body.error.code, 'UNAVAILABLE');

  const up = await request(app).get('/api/health');
  assert.equal(up.status, 200);
  assert.equal(up.body.data.db, 'up');
});
