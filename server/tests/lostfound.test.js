// Lost & Found module tests (Part B). FR-7 to FR-12, NFR-5.
import { before, after, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  app, request, startTestDb, stopTestDb, clearDb, createUser, createAdmin, agentFor, interleave,
} from './helpers.js';
import { LostItem } from '../src/modules/lostfound/lostItem.model.js';
import { env } from '../src/config/env.js';

// A real 1x1 PNG, small enough to upload in a test.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
  'base64',
);
const DAY = 24 * 60 * 60 * 1000;
const PAKISTAN_OFFSET_MS = 5 * 60 * 60 * 1000;
// A calendar day as Pakistan sees it, which is what the server judges dates against.
const isoDay = (offsetDays) =>
  new Date(Date.now() + PAKISTAN_OFFSET_MS + offsetDays * DAY).toISOString().slice(0, 10);

let ayesha;
let bilal;
let admin;
let unverified;

before(startTestDb);
after(stopTestDb);
beforeEach(async () => {
  await clearDb();
  ayesha = await createUser({ name: 'Ayesha Khan', department: 'SEECS' });
  bilal = await createUser({ name: 'Bilal Ahmed', department: 'SMME' });
  admin = await createAdmin();
  unverified = await createUser({ isVerified: false });
});

// Two listings owned by Ayesha and one by Bilal.
async function seedItems() {
  const [calculator, wallet, keys] = await LostItem.create([
    {
      type: 'Lost', itemName: 'Black Casio calculator', description: 'Left it in the LT after the quiz.',
      category: 'Electronics', location: 'SEECS LT-2', date: new Date(Date.now() - 2 * DAY), owner: ayesha._id,
    },
    {
      type: 'Found', itemName: 'Brown leather wallet', description: 'Found near the ATM, no cash inside.',
      category: 'Personal', location: 'Student Services Centre', date: new Date(Date.now() - DAY), owner: ayesha._id,
      contactMethod: 'phone',
    },
    {
      type: 'Found', itemName: 'Bunch of keys', description: 'Three keys on a red ring.',
      category: 'Other', location: 'C1 Cafeteria', date: new Date(Date.now() - 3 * DAY), owner: bilal._id,
      status: 'Resolved',
    },
  ]);
  return { calculator, wallet, keys };
}

const body = (over = {}) => ({
  type: 'Lost',
  itemName: 'Blue Jansport backpack',
  description: 'Has a water bottle in the side pocket.',
  category: 'Personal',
  location: 'SEECS Lawn',
  date: isoDay(-1),
  contactMethod: 'email',
  ...over,
});

// Posts a listing as multipart, so the upload middleware runs like it does in the browser.
function postForm(agent, fields, attach) {
  let req = agent.post('/api/lost-found');
  for (const [key, value] of Object.entries(fields)) req = req.field(key, value);
  return attach ? req.attach('image', attach.buffer, attach.options) : req;
}

const names = (res) => res.body.data.items.map((i) => i.itemName);

test('posting a listing: guests 401, unverified 403, verified 201 and it is live at once', async () => {
  const guest = await request(app).post('/api/lost-found').send(body());
  assert.equal(guest.status, 401);

  const notVerified = await agentFor(unverified);
  const blocked = await notVerified.post('/api/lost-found').send(body());
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.error.code, 'NOT_VERIFIED');

  const agent = await agentFor(ayesha);
  const created = await agent.post('/api/lost-found').send(body());
  assert.equal(created.status, 201);
  assert.equal(created.body.data.status, 'Open');
  assert.equal(created.body.data.isMine, true);
  assert.equal(created.body.data.owner.name, 'Ayesha Khan');

  // FR-8: published immediately, with no approval step.
  const list = await request(app).get('/api/lost-found');
  assert.equal(list.status, 200);
  assert.deepEqual(names(list), ['Blue Jansport backpack']);
});

test('a photo is stored under /uploads; oversized and non-image files are refused', async () => {
  const agent = await agentFor(ayesha);

  const withPhoto = await postForm(agent, body(), { buffer: PNG, options: 'a.png' });
  assert.equal(withPhoto.status, 201);
  assert.match(withPhoto.body.data.imageUrl, /^\/uploads\//);
  const stored = path.join(env.uploadsDir, path.basename(withPhoto.body.data.imageUrl));
  assert.ok(fs.existsSync(stored));
  fs.rmSync(stored, { force: true });

  const tooBig = await postForm(agent, body({ itemName: 'Big photo item' }), {
    buffer: Buffer.alloc(3 * 1024 * 1024, 1),
    options: 'big.png',
  });
  assert.equal(tooBig.status, 400);
  assert.equal(tooBig.body.error.code, 'VALIDATION');
  assert.ok(tooBig.body.error.fields.image);

  const notAnImage = await postForm(agent, body({ itemName: 'Fake jpg item' }), {
    buffer: Buffer.from('not really a photo'),
    options: { filename: 'x.jpg', contentType: 'text/plain' },
  });
  assert.equal(notAnImage.status, 400);
  assert.ok(notAnImage.body.error.fields.image);

  // Neither bad upload created a listing.
  const list = await request(app).get('/api/lost-found');
  assert.deepEqual(names(list), ['Blue Jansport backpack']);
});

test('a post that fails validation leaves no photo behind (review on PR #6)', async () => {
  const agent = await agentFor(ayesha);
  const before = fs.readdirSync(env.uploadsDir);

  // The upload runs before validation, so this one is stored and then has to be cleaned up.
  const rejected = await postForm(agent, body({ date: isoDay(1) }), { buffer: PNG, options: 'a.png' });
  assert.equal(rejected.status, 400);
  assert.ok(rejected.body.error.fields.date);

  assert.deepEqual(fs.readdirSync(env.uploadsDir), before);
});

test('an error after the listing is saved keeps its photo', async () => {
  const agent = await agentFor(ayesha);
  const before = new Set(fs.readdirSync(env.uploadsDir));
  const populate = mock.method(LostItem.prototype, 'populate', async () => {
    throw new Error('database hiccup');
  });
  try {
    const res = await postForm(agent, body(), { buffer: PNG, options: 'a.png' });
    assert.equal(res.status, 500);
  } finally {
    populate.mock.restore();
  }
  const saved = await LostItem.findOne({ itemName: 'Blue Jansport backpack' });
  assert.ok(saved?.imageUrl, 'the listing was saved with a photo');
  const added = fs.readdirSync(env.uploadsDir).filter((f) => !before.has(f));
  assert.deepEqual(added, [path.basename(saved.imageUrl)], 'and the photo is still there');
});

test('validation: a future date, missing fields and a bad category all return field errors', async () => {
  const agent = await agentFor(ayesha);

  const future = await agent.post('/api/lost-found').send(body({ date: isoDay(1) }));
  assert.equal(future.status, 400);
  assert.ok(future.body.error.fields.date);

  // Today in Pakistan is always allowed, including between midnight and 5 am when the
  // UTC day is still yesterday (review on PR #6).
  const todayPkt = await agent.post('/api/lost-found').send(body({ itemName: 'Today item', date: isoDay(0) }));
  assert.equal(todayPkt.status, 201);

  const empty = await agent.post('/api/lost-found').send({});
  assert.equal(empty.status, 400);
  assert.ok(empty.body.error.fields.itemName);
  assert.ok(empty.body.error.fields.location);

  const badCategory = await agent.post('/api/lost-found').send(body({ category: 'Gadgets' }));
  assert.equal(badCategory.status, 400);
  assert.ok(badCategory.body.error.fields.category);
});

test('no response ever carries an email, a phone number or a password hash (NFR-5)', async () => {
  await seedItems();
  const agent = await agentFor(bilal);
  const created = await agent.post('/api/lost-found').send(body());
  const detail = await request(app).get(`/api/lost-found/${created.body.data.id}`);
  const list = await request(app).get('/api/lost-found');

  for (const payload of [created.body, detail.body, list.body]) {
    const json = JSON.stringify(payload);
    assert.doesNotMatch(json, /@seecs|@smme|@nust/i);
    // Keys, not values: "contactMethod":"email" is fine, an "email": field is not.
    assert.doesNotMatch(json, /passwordHash|"email"\s*:|"phone"\s*:/);
  }
  // The poster's contact choice is still visible, just never the contact itself.
  assert.equal(detail.body.data.contactMethod, 'email');
});

test('search is regex-safe and matches the name, description and location', async () => {
  await seedItems();

  const cpp = await request(app).get('/api/lost-found?q=C%2B%2B&status=Any');
  assert.equal(cpp.status, 200);
  assert.deepEqual(cpp.body.data.items, []);

  const star = await request(app).get('/api/lost-found').query({ q: 'chai*', status: 'Any' });
  assert.equal(star.status, 200);

  const paren = await request(app).get('/api/lost-found').query({ q: '(', status: 'Any' });
  assert.equal(paren.status, 200);

  const casio = await request(app).get('/api/lost-found').query({ q: 'casio' });
  assert.deepEqual(names(casio), ['Black Casio calculator']);

  const byLocation = await request(app).get('/api/lost-found').query({ q: 'atm' });
  assert.deepEqual(names(byLocation), ['Brown leather wallet']);
});

test('filters: type, category and status, newest first', async () => {
  await seedItems();

  const found = await request(app).get('/api/lost-found').query({ type: 'Found', status: 'Open' });
  assert.deepEqual(names(found), ['Brown leather wallet']);

  const electronics = await request(app).get('/api/lost-found').query({ category: 'Electronics' });
  assert.deepEqual(names(electronics), ['Black Casio calculator']);

  const resolved = await request(app).get('/api/lost-found').query({ status: 'Resolved' });
  assert.deepEqual(names(resolved), ['Bunch of keys']);

  // No status means Open only, newest first.
  const open = await request(app).get('/api/lost-found');
  assert.deepEqual(names(open), ['Brown leather wallet', 'Black Casio calculator']);
  assert.equal(open.body.data.total, 2);
});

test('a removed listing disappears everywhere except for its owner, an admin and /mine', async () => {
  const { calculator } = await seedItems();
  await LostItem.updateOne({ _id: calculator._id }, { isRemoved: true });

  const list = await request(app).get('/api/lost-found');
  assert.ok(!names(list).includes('Black Casio calculator'));

  const search = await request(app).get('/api/lost-found').query({ q: 'casio', status: 'Any' });
  assert.deepEqual(search.body.data.items, []);

  const stranger = await request(app).get(`/api/lost-found/${calculator._id}`);
  assert.equal(stranger.status, 404);

  // Not just guests: a signed-in member who does not own it is refused too (review on PR #6).
  const memberAgent = await agentFor(bilal);
  const member = await memberAgent.get(`/api/lost-found/${calculator._id}`);
  assert.equal(member.status, 404);
  const memberList = await memberAgent.get('/api/lost-found');
  assert.ok(!memberList.body.data.items.some((i) => i.itemName === 'Black Casio calculator'));

  const ownerAgent = await agentFor(ayesha);
  const owner = await ownerAgent.get(`/api/lost-found/${calculator._id}`);
  assert.equal(owner.status, 200);
  assert.equal(owner.body.data.isRemoved, true);

  const adminAgent = await agentFor(admin);
  const asAdmin = await adminAgent.get(`/api/lost-found/${calculator._id}`);
  assert.equal(asAdmin.status, 200);

  const mine = await ownerAgent.get('/api/lost-found/mine');
  assert.equal(mine.status, 200);
  assert.ok(mine.body.data.items.some((i) => i.itemName === 'Black Casio calculator' && i.isRemoved === true));
  // /mine is yours only.
  assert.ok(!mine.body.data.items.some((i) => i.itemName === 'Bunch of keys'));
});

test('resolving: the owner can, a stranger gets 403, a guest gets 401, and it is idempotent', async () => {
  const { calculator } = await seedItems();

  const guest = await request(app).patch(`/api/lost-found/${calculator._id}/resolve`);
  assert.equal(guest.status, 401);

  const strangerAgent = await agentFor(bilal);
  const stranger = await strangerAgent.patch(`/api/lost-found/${calculator._id}/resolve`);
  assert.equal(stranger.status, 403);

  const ownerAgent = await agentFor(ayesha);
  const first = await ownerAgent.patch(`/api/lost-found/${calculator._id}/resolve`);
  assert.equal(first.status, 200);
  assert.equal(first.body.data.status, 'Resolved');

  const afterFirst = await LostItem.findById(calculator._id);

  const again = await ownerAgent.patch(`/api/lost-found/${calculator._id}/resolve`);
  assert.equal(again.status, 200);
  assert.equal(again.body.data.status, 'Resolved');
  // Idempotent means it does not write at all the second time (review on PR #6).
  const afterSecond = await LostItem.findById(calculator._id);
  assert.equal(afterSecond.updatedAt.getTime(), afterFirst.updatedAt.getTime());
});

test('deleting: a stranger gets 403; the owner removes the listing and its photo', async () => {
  const agent = await agentFor(ayesha);
  const created = await postForm(agent, body(), { buffer: PNG, options: 'a.png' });
  assert.equal(created.status, 201);
  const stored = path.join(env.uploadsDir, path.basename(created.body.data.imageUrl));
  assert.ok(fs.existsSync(stored));

  const strangerAgent = await agentFor(bilal);
  const stranger = await strangerAgent.delete(`/api/lost-found/${created.body.data.id}`);
  assert.equal(stranger.status, 403);
  assert.ok(fs.existsSync(stored));

  const deleted = await agent.delete(`/api/lost-found/${created.body.data.id}`);
  assert.equal(deleted.status, 200);
  assert.equal(fs.existsSync(stored), false);

  const gone = await request(app).get(`/api/lost-found/${created.body.data.id}`);
  assert.equal(gone.status, 404);
});

test('a bad id gives a clean 404, and /mine needs a verified account', async () => {
  const missing = await request(app).get('/api/lost-found/not-an-id');
  assert.equal(missing.status, 404);

  const guest = await request(app).get('/api/lost-found/mine');
  assert.equal(guest.status, 401);

  const notVerified = await agentFor(unverified);
  const blocked = await notVerified.get('/api/lost-found/mine');
  assert.equal(blocked.status, 403);
});

test('pagination caps the page size and reports the page count', async () => {
  const many = Array.from({ length: 15 }, (_, i) => ({
    type: 'Lost', itemName: `Item ${String(i).padStart(2, '0')}`, description: 'A spare item.', category: 'Other',
    location: 'Campus', date: new Date(Date.now() - DAY), owner: ayesha._id,
  }));
  await LostItem.create(many);

  const first = await request(app).get('/api/lost-found').query({ limit: 10 });
  assert.equal(first.body.data.items.length, 10);
  assert.equal(first.body.data.total, 15);
  assert.equal(first.body.data.pages, 2);

  const second = await request(app).get('/api/lost-found').query({ limit: 10, page: 2 });
  assert.equal(second.body.data.items.length, 5);
  assert.equal(second.body.data.page, 2);
});

test('resolving an item deleted at the same moment is 404, not 500', async () => {
  const { calculator } = await seedItems();
  const restore = interleave(LostItem, 'findOneAndUpdate', {
    before: () => LostItem.deleteOne({ _id: calculator._id }),
  });
  const res = await (await agentFor(ayesha)).patch(`/api/lost-found/${calculator._id}/resolve`);
  restore();
  assert.equal(res.status, 404);
});
