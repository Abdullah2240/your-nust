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
  for (let i = 0; i < 501; i += 1) last = await login(`nobody${i}@seecs.edu.pk`, 'wrong-password');
  assert.equal(last.status, 429);
  assert.equal(last.body.error.code, 'RATE_LIMITED');
});

const forgot = (email, ip = '203.0.113.1') => request(app).post('/api/auth/forgot-password').set('X-Forwarded-For', ip).send({ email });
const resend = (email, ip = '203.0.113.1') => request(app).post('/api/auth/resend-verification').set('X-Forwarded-For', ip).send({ email });

test('one connection cannot flood one email address with reset emails', async () => {
  const user = await createUser();
  for (let i = 0; i < 5; i += 1) assert.equal((await forgot(user.email)).status, 200);
  assert.equal((await forgot(user.email)).status, 429);

  const another = await createUser();
  assert.equal((await forgot(another.email)).status, 200, 'another email address is fine');
});

test('someone else using up the reset emails does not block the owner', async () => {
  const user = await createUser();
  for (let i = 0; i < 5; i += 1) await forgot(user.email, '198.51.100.7');
  assert.equal((await forgot(user.email, '198.51.100.7')).status, 429);
  assert.equal((await forgot(user.email, '203.0.113.9')).status, 200, 'the owner on their own connection');
});

test('verification emails and reset emails have separate counters', async () => {
  const user = await createUser();
  for (let i = 0; i < 5; i += 1) assert.equal((await resend(user.email)).status, 200);
  assert.equal((await resend(user.email)).status, 429);
  assert.equal((await forgot(user.email)).status, 200, 'reset still works');
});

test('one email address gets at most 20 reset emails from all connections together', async () => {
  const user = await createUser();
  for (let i = 0; i < 20; i += 1) assert.equal((await forgot(user.email, `192.0.2.${i + 1}`)).status, 200);
  assert.equal((await forgot(user.email, '192.0.2.200')).status, 429);
});
