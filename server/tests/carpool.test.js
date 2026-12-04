import { after, before, beforeEach, test } from 'node:test';
import { mock } from 'node:test';
import assert from 'node:assert/strict';
import { app, request, startTestDb, stopTestDb, clearDb, createUser, createAdmin, agentFor, interleave } from './helpers.js';
import { Ride } from '../src/modules/carpool/ride.model.js';
import { Notification } from '../src/modules/notifications/notification.model.js';
import { InterestRequest } from '../src/modules/requests/request.model.js';

before(startTestDb);
after(stopTestDb);
beforeEach(clearDb);

const future = (hours = 24) => new Date(Date.now() + hours * 3600 * 1000).toISOString();
const oneTime = (extra = {}) => ({ kind: 'offer', frequency: 'one-time', origin: 'G-11', destination: 'H-12', departAt: future(), seats: 2, ...extra });
const recurring = (extra = {}) => ({ kind: 'offer', frequency: 'recurring', origin: 'I-8', destination: 'H-12', days: ['Mon', 'Wed'], time: '08:00', seats: 3, ...extra });

async function makeRide(owner, extra = {}) {
  return Ride.create({ kind: 'offer', frequency: 'one-time', origin: 'G-11', destination: 'H-12', departAt: new Date(Date.now() + 86400000), seats: 2, owner: owner._id, ...extra });
}

test('carpool is for verified members only', async () => {
  assert.equal((await request(app).get('/api/carpool')).status, 401);
  const unverified = await agentFor(await createUser({ isVerified: false }));
  assert.equal((await unverified.get('/api/carpool')).status, 403);
  assert.equal((await unverified.post('/api/carpool').send(oneTime())).status, 403);
  assert.equal((await (await agentFor(await createUser())).get('/api/carpool')).status, 200);
});

test('one-time rides are approved at once; recurring rides wait for an admin', async () => {
  const owner = await createUser();
  const admin = await createAdmin();
  const a = await agentFor(owner);

  const one = await a.post('/api/carpool').send(oneTime());
  assert.equal(one.status, 201);
  assert.equal(one.body.data.approval, 'approved');
  assert.equal(one.body.data.isMine, true);

  const rec = await a.post('/api/carpool').send(recurring());
  assert.equal(rec.status, 201);
  assert.equal(rec.body.data.approval, 'pending');
  assert.equal(await Notification.countDocuments({ user: admin._id, type: 'admin_queue' }), 1);

  const viewer = await agentFor(await createUser());
  assert.equal((await viewer.get('/api/carpool')).body.data.total, 1);
  assert.equal((await viewer.get('/api/carpool')).body.data.items[0].isMine, false);
  assert.equal((await viewer.get(`/api/carpool/${rec.body.data.id}`)).status, 404);

  const adm = await agentFor(admin);
  assert.equal((await adm.get('/api/carpool/admin/pending')).body.data.total, 1);
  assert.equal((await adm.patch(`/api/carpool/${rec.body.data.id}/approval`).send({ decision: 'rejected' })).status, 400);
  const ok = await adm.patch(`/api/carpool/${rec.body.data.id}/approval`).send({ decision: 'approved' });
  assert.equal(ok.body.data.approval, 'approved');
  assert.equal((await viewer.get('/api/carpool')).body.data.total, 2);
  assert.equal(await Notification.countDocuments({ user: owner._id, type: 'post_approved' }), 1);
});

test('validation: past time, missing days, same start and end, bad seats', async () => {
  const a = await agentFor(await createUser());
  const past = await a.post('/api/carpool').send(oneTime({ departAt: new Date(Date.now() - 60000).toISOString() }));
  assert.equal(past.status, 400);
  assert.ok(past.body.error.fields.departAt);
  const noDays = await a.post('/api/carpool').send(recurring({ days: [] }));
  assert.ok(noDays.body.error.fields.days);
  const same = await a.post('/api/carpool').send(oneTime({ destination: 'g-11' }));
  assert.ok(same.body.error.fields.destination);
  assert.ok((await a.post('/api/carpool').send(oneTime({ seats: 0 }))).body.error.fields.seats);
  assert.ok((await a.post('/api/carpool').send(recurring({ time: '8am' }))).body.error.fields.time);
  assert.equal((await a.post('/api/carpool').send({ kind: 'offer' })).status, 400);
});

test('list filters, search with regex characters, and hiding old or removed rides', async () => {
  const owner = await createUser();
  await makeRide(owner, { origin: 'Bahria Phase 7' });
  await makeRide(owner, { kind: 'request', origin: 'I-8' });
  await makeRide(owner, { frequency: 'recurring', departAt: undefined, days: ['Mon'], time: '08:00' });
  await makeRide(owner, { departAt: new Date(Date.now() - 5 * 3600 * 1000) }); // left 5 hours ago
  await makeRide(owner, { isRemoved: true });
  await makeRide(owner, { status: 'Cancelled' });
  const a = await agentFor(await createUser());
  const get = async (q) => (await a.get(`/api/carpool${q}`)).body.data;
  assert.equal((await get('')).total, 3);
  assert.equal((await get('?kind=request')).total, 1);
  assert.equal((await get('?frequency=recurring')).total, 1);
  assert.equal((await get('?q=bahria')).total, 1);
  assert.equal((await get('?q=(')).total, 0);
  assert.equal((await get('?status=Cancelled')).total, 1);
});

test('status=Active lists only rides with seats left that have not already gone (Home uses it)', async () => {
  const owner = await createUser();
  await makeRide(owner, { origin: 'Joinable' });
  await makeRide(owner, { origin: 'Full one', seats: 0, status: 'Full' });
  await makeRide(owner, { origin: 'Left long ago', departAt: new Date(Date.now() - 5 * 3600 * 1000) });
  const a = await agentFor(await createUser());
  const active = (await a.get('/api/carpool?status=Active')).body.data;
  assert.deepEqual(active.items.map((r) => r.origin), ['Joinable']);
  assert.equal(active.total, 1);
});

test('rides never expose the owner email or phone', async () => {
  const owner = await createUser({ phone: '03001234567' });
  const ride = await makeRide(owner);
  const a = await agentFor(await createUser());
  for (const url of ['/api/carpool', `/api/carpool/${ride.id}`]) {
    const text = JSON.stringify((await a.get(url)).body);
    assert.ok(!text.includes('@seecs.edu.pk'), url);
    assert.ok(!text.includes('03001234567'), url);
  }
});

test('owner can update seats, notes and status; others cannot; Full follows the seat count', async () => {
  const owner = await createUser();
  const ride = await makeRide(owner);
  assert.equal((await (await agentFor(await createUser())).patch(`/api/carpool/${ride.id}`).send({ seats: 1 })).status, 403);
  const a = await agentFor(owner);
  assert.equal((await a.patch(`/api/carpool/${ride.id}`).send({ origin: 'Elsewhere' })).status, 400);
  assert.equal((await a.patch(`/api/carpool/${ride.id}`).send({ seats: 0 })).body.data.status, 'Full');
  assert.equal((await a.patch(`/api/carpool/${ride.id}`).send({ seats: 2 })).body.data.status, 'Active');
  assert.equal((await a.patch(`/api/carpool/${ride.id}`).send({ status: 'Cancelled' })).body.data.status, 'Cancelled');
  assert.equal((await a.patch(`/api/carpool/${ride.id}`).send({ notes: 'x' })).status, 409);
});

test('/mine returns my rides in every state', async () => {
  const owner = await createUser();
  await makeRide(owner);
  await makeRide(owner, { approval: 'pending', frequency: 'recurring', days: ['Mon'], time: '08:00' });
  await makeRide(await createUser());
  assert.equal((await (await agentFor(owner)).get('/api/carpool/mine')).body.data.total, 2);
});

test('owner can mark an offer Full (seats become 0); reopening needs seats', async () => {
  const owner = await createUser();
  const ride = await makeRide(owner, { seats: 2 });
  const a = await agentFor(owner);
  const full = await a.patch(`/api/carpool/${ride.id}`).send({ status: 'Full' });
  assert.equal(full.status, 200);
  assert.equal(full.body.data.status, 'Full');
  assert.equal(full.body.data.seats, 0);
  const reopen = await a.patch(`/api/carpool/${ride.id}`).send({ status: 'Active' });
  assert.equal(reopen.status, 400);
  assert.ok(reopen.body.error.fields.seats);
  const back = await a.patch(`/api/carpool/${ride.id}`).send({ status: 'Active', seats: 2 });
  assert.equal(back.body.data.status, 'Active');
  assert.equal(back.body.data.seats, 2);
  // Editing only the notes never touches seats or status
  const notes = await a.patch(`/api/carpool/${ride.id}`).send({ notes: 'Meet at Gate 1' });
  assert.equal(notes.body.data.seats, 2);
  assert.equal(notes.body.data.status, 'Active');
});

test('cancelling or completing a ride notifies riders whose requests were accepted', async () => {
  const owner = await createUser();
  const rider = await createUser();
  const pendingRider = await createUser();
  const ride = await makeRide(owner);
  await InterestRequest.create({ targetType: 'carpool', targetId: ride._id, requester: rider._id, owner: owner._id, message: 'Please take me along.', status: 'approved' });
  await InterestRequest.create({ targetType: 'carpool', targetId: ride._id, requester: pendingRider._id, owner: owner._id, message: 'Please take me along.', status: 'pending' });
  const res = await (await agentFor(owner)).patch(`/api/carpool/${ride.id}`).send({ status: 'Cancelled' });
  assert.equal(res.status, 200);
  assert.equal(await Notification.countDocuments({ user: rider._id, type: 'status_update' }), 1);
  assert.equal(await Notification.countDocuments({ user: pendingRider._id, type: 'status_update' }), 0);
});

test('a seat edit that races an approval is refused, and status still matches seats', async () => {
  const owner = await createUser();
  const ride = await makeRide(owner); // 2 seats
  const a = await agentFor(owner);
  const restore = interleave(Ride, 'findOneAndUpdate', {
    before: () => Ride.updateOne({ _id: ride._id }, { $inc: { seats: -1 } }),
  });
  const res = await a.patch(`/api/carpool/${ride.id}`).send({ seats: 3 });
  restore();
  assert.equal(res.status, 409);
  assert.equal(res.body.error.message, 'Someone just joined this ride. Reload and try again.');
  const stored = await Ride.findById(ride.id);
  assert.equal(stored.seats, 1);
  assert.equal(stored.status, 'Active');
});

test('cancel wins even if an approval lands first', async () => {
  const owner = await createUser();
  const ride = await makeRide(owner);
  const a = await agentFor(owner);
  const restore = interleave(Ride, 'findOneAndUpdate', {
    before: () => Ride.updateOne({ _id: ride._id }, { seats: 0, status: 'Full' }),
  });
  const res = await a.patch(`/api/carpool/${ride.id}`).send({ status: 'Cancelled' });
  restore();
  assert.equal(res.status, 200);
  assert.equal((await Ride.findById(ride.id)).status, 'Cancelled');
});

test('seat edit reopens a full ride, and 0 seats makes it full', async () => {
  const owner = await createUser();
  const ride = await makeRide(owner, { seats: 0, status: 'Full' });
  const a = await agentFor(owner);
  assert.equal((await a.patch(`/api/carpool/${ride.id}`).send({ seats: 2 })).body.data.status, 'Active');
  assert.equal((await a.patch(`/api/carpool/${ride.id}`).send({ seats: 0 })).body.data.status, 'Full');
});

test('list pages across one-time then recurring rides with no gaps', async () => {
  const owner = await createUser();
  for (let i = 1; i <= 7; i += 1) {
    await makeRide(owner, { origin: `One ${i}`, departAt: new Date(Date.now() + i * 3600 * 1000) });
  }
  for (let i = 1; i <= 5; i += 1) {
    await makeRide(owner, {
      origin: `Rec ${i}`, frequency: 'recurring', departAt: undefined, days: ['Mon'], time: '08:00',
      createdAt: new Date(Date.now() - (10 - i) * 60000), // Rec 5 is the newest
    });
  }
  const a = await agentFor(await createUser());
  const page = async (n) => (await a.get(`/api/carpool?limit=5&page=${n}`)).body.data;
  const p2 = await page(2);
  assert.equal(p2.total, 12);
  assert.deepEqual(p2.items.map((r) => r.origin), ['One 6', 'One 7', 'Rec 5', 'Rec 4', 'Rec 3']);
  assert.deepEqual((await page(3)).items.map((r) => r.origin), ['Rec 2', 'Rec 1']);
});

test('a member can have at most 5 open rides', async () => {
  const a = await agentFor(await createUser());
  const ids = [];
  for (let i = 0; i < 5; i += 1) {
    const res = await a.post('/api/carpool').send(oneTime({ origin: `Cap ${i}` }));
    assert.equal(res.status, 201);
    ids.push(res.body.data.id);
  }
  const sixth = await a.post('/api/carpool').send(oneTime({ origin: 'Cap 5' }));
  assert.equal(sixth.status, 409);
  assert.equal(sixth.body.error.message, 'You already have 5 open rides. Complete or cancel one first.');
  await a.patch(`/api/carpool/${ids[0]}`).send({ status: 'Cancelled' });
  assert.equal((await a.post('/api/carpool').send(oneTime({ origin: 'Cap 6' }))).status, 201);
});

test('the list counts in the database instead of loading every ride', async () => {
  const owner = await createUser();
  for (let i = 0; i < 3; i += 1) await makeRide(owner, { origin: `Count ${i}` });
  const a = await agentFor(await createUser());
  const count = mock.method(Ride, 'countDocuments');
  const res = await a.get('/api/carpool?limit=1');
  const calls = count.mock.callCount();
  count.mock.restore();
  assert.equal(res.body.data.items.length, 1);
  assert.equal(res.body.data.total, 3);
  assert.ok(calls >= 1);
});

test('two admins deciding one recurring ride: the second gets 409 and sends no notification', async () => {
  const owner = await createUser();
  const ride = await makeRide(owner, { frequency: 'recurring', departAt: undefined, days: ['Mon'], time: '08:00', approval: 'pending' });
  const admin = await agentFor(await createAdmin());
  const restore = interleave(Ride, 'findOneAndUpdate', {
    before: () => Ride.updateOne({ _id: ride._id }, { approval: 'approved' }),
  });
  const res = await admin.patch(`/api/carpool/${ride.id}/approval`).send({ decision: 'rejected', reason: 'Route is too vague.' });
  restore();
  assert.equal(res.status, 409);
  assert.equal(res.body.error.message, 'This ride has already been reviewed.');
  assert.equal((await Ride.findById(ride.id)).approval, 'approved');
  assert.equal(await Notification.countDocuments({ user: owner._id, type: 'post_rejected' }), 0);
});

test('rides that already left or were rejected do not count towards the open-ride cap', async () => {
  const driver = await createUser();
  for (let i = 0; i < 4; i += 1) {
    await makeRide(driver, { origin: `Old ${i}`, departAt: new Date(Date.now() - (i + 1) * 86400000) }); // never marked Completed
  }
  await makeRide(driver, { frequency: 'recurring', departAt: undefined, days: ['Tue'], time: '09:00', approval: 'rejected' });
  await makeRide(driver, { origin: 'Tomorrow' });
  const a = await agentFor(driver);
  assert.equal((await a.post('/api/carpool').send(oneTime({ origin: 'New one' }))).status, 201);
});
