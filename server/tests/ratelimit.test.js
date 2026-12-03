// Sign-in and email limits. They are switched off for the other tests, so this file turns them on
// before the app is loaded.
import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.ENABLE_RATE_LIMITS = '1';
const { app, request, startTestDb, stopTestDb, clearDb, createUser, PASSWORD } = await import('./helpers.js');

before(startTestDb);
after(stopTestDb);
beforeEach(clearDb);

const login = (email, password = PASSWORD) => request(app).post('/api/auth/login').send({ email, password });

test('many successful sign-ins from one address never lock anyone out', async () => {
  const user = await createUser();
  for (let i = 0; i < 25; i += 1) {
    const res = await login(user.email);
    assert.equal(res.status, 200, `sign-in ${i + 1}`);
  }
});

test('repeated wrong passwords lock that account out of this address, others still sign in', async () => {
  const victim = await createUser();
  const other = await createUser();
  for (let i = 0; i < 10; i += 1) assert.equal((await login(victim.email, 'wrong-password')).status, 401);

  const blocked = await login(victim.email, 'wrong-password');
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.error.code, 'RATE_LIMITED');
  assert.equal((await login(victim.email)).status, 429, 'even the right password waits');
  assert.equal((await login(other.email)).status, 200, 'a different account on the same connection is fine');
});

test('trying many different accounts from one address is stopped too', async () => {
  let last;
  for (let i = 0; i < 101; i += 1) last = await login(`nobody${i}@seecs.edu.pk`, 'wrong-password');
  assert.equal(last.status, 429);
  assert.equal(last.body.error.code, 'RATE_LIMITED');
});

test('one email address cannot be flooded with verification or reset emails', async () => {
  const user = await createUser();
  for (let i = 0; i < 5; i += 1) assert.equal((await request(app).post('/api/auth/forgot-password').send({ email: user.email })).status, 200);
  assert.equal((await request(app).post('/api/auth/forgot-password').send({ email: user.email })).status, 429);
  assert.equal((await request(app).post('/api/auth/resend-verification').send({ email: user.email })).status, 429, 'same address, other endpoint');

  const another = await createUser();
  assert.equal((await request(app).post('/api/auth/forgot-password').send({ email: another.email })).status, 200);
});
