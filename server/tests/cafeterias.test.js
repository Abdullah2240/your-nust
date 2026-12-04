// Cafeterias module tests (Part B). FR-13, FR-14, FR-16, NFR-6.
import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  app, request, startTestDb, stopTestDb, clearDb, createUser, createAdmin, agentFor,
} from './helpers.js';
import { MenuItem } from '../src/modules/cafeterias/menuItem.model.js';

before(startTestDb);
after(stopTestDb);
beforeEach(async () => {
  await clearDb();
  await MenuItem.create([
    { cafeteria: 'C1', name: 'Chai', category: 'Drinks', price: 60 },
    { cafeteria: 'C1', name: 'Chicken Biryani', category: 'Rice', price: 250 },
    { cafeteria: 'C3', name: 'Pakora Plate', category: 'Snacks', price: 150 },
    { cafeteria: 'C2', name: 'Zinger Burger', category: 'Fast food', price: 380 },
    { cafeteria: 'C4', name: 'Naan', category: 'Breads', price: 40 },
    { cafeteria: 'C4', name: 'Kheer', category: 'Desserts', price: 140, isAvailable: false },
  ]);
});

const names = (body) => body.data.map((i) => i.name);

test('filter by cafeteria returns its items sorted by price ascending', async () => {
  const res = await request(app).get('/api/cafeterias/items').query({ cafeteria: 'C1' });
  assert.equal(res.status, 200);
  assert.deepEqual(names(res.body), ['Chai', 'Chicken Biryani']);
});

test('search matches the name, and special regex characters never crash', async () => {
  const biry = await request(app).get('/api/cafeterias/items').query({ q: 'biry' });
  assert.equal(biry.status, 200);
  assert.deepEqual(names(biry.body), ['Chicken Biryani']);

  const cpp = await request(app).get('/api/cafeterias/items?q=C%2B%2B');
  assert.equal(cpp.status, 200);
  assert.deepEqual(cpp.body.data, []);

  const paren = await request(app).get('/api/cafeterias/items').query({ q: '(' });
  assert.equal(paren.status, 200);
});

test('minPrice is inclusive and maxPrice is exclusive', async () => {
  const under150 = await request(app).get('/api/cafeterias/items').query({ minPrice: 0, maxPrice: 150 });
  assert.equal(under150.status, 200);
  assert.ok(!names(under150.body).includes('Pakora Plate'));

  const mid = await request(app).get('/api/cafeterias/items').query({ minPrice: 150, maxPrice: 300 });
  assert.equal(mid.status, 200);
  assert.ok(names(mid.body).includes('Pakora Plate'));
});

test('sort=price_desc puts the most expensive dish first', async () => {
  const res = await request(app).get('/api/cafeterias/items').query({ sort: 'price_desc' });
  assert.equal(res.status, 200);
  assert.equal(res.body.data[0].name, 'Zinger Burger');
});

test('guests never see unavailable items; admins can ask for them', async () => {
  const guest = await request(app).get('/api/cafeterias/items');
  assert.equal(guest.status, 200);
  assert.ok(!names(guest.body).includes('Kheer'));

  const admin = await createAdmin();
  const agent = await agentFor(admin);
  const all = await agent.get('/api/cafeterias/items').query({ includeUnavailable: 'true' });
  assert.equal(all.status, 200);
  assert.ok(names(all.body).includes('Kheer'));

  // A member asking for unavailable items is still only shown available ones.
  const member = await createUser();
  const memberAgent = await agentFor(member);
  const filtered = await memberAgent.get('/api/cafeterias/items').query({ includeUnavailable: 'true' });
  assert.equal(filtered.status, 200);
  assert.ok(!names(filtered.body).includes('Kheer'));
});

test('summary covers C1 to C4 in order, skipping drinks, breads and unavailable items for cheapest', async () => {
  const res = await request(app).get('/api/cafeterias/summary');
  assert.equal(res.status, 200);
  const summary = res.body.data;
  assert.equal(summary.length, 4);
  assert.equal(summary[0].cafeteria, 'C1');
  assert.deepEqual(summary.map((s) => s.cafeteria), ['C1', 'C2', 'C3', 'C4']);

  const c1 = summary[0];
  assert.equal(c1.cheapest.name, 'Chicken Biryani'); // Chai is a drink
  const c4 = summary[3];
  assert.equal(c4.cheapest, null); // Naan is Breads, Kheer is unavailable
});

test('members cannot create items; admin validation and duplicates are rejected', async () => {
  const member = await createUser();
  const memberAgent = await agentFor(member);
  const forbidden = await memberAgent.post('/api/cafeterias/items')
    .send({ cafeteria: 'C1', name: 'Samosa', category: 'Snacks', price: 50 });
  assert.equal(forbidden.status, 403);

  const admin = await createAdmin();
  const agent = await agentFor(admin);

  const badPrice = await agent.post('/api/cafeterias/items')
    .send({ cafeteria: 'C1', name: 'Samosa', category: 'Snacks', price: 0 });
  assert.equal(badPrice.status, 400);
  assert.ok(badPrice.body.error.fields.price);

  const duplicate = await agent.post('/api/cafeterias/items')
    .send({ cafeteria: 'C1', name: 'chai', category: 'Drinks', price: 70 });
  assert.equal(duplicate.status, 409);
});

test('admin can create and patch an item', async () => {
  const admin = await createAdmin();
  const agent = await agentFor(admin);

  const created = await agent.post('/api/cafeterias/items')
    .send({ cafeteria: 'C2', name: 'Club Sandwich', category: 'Fast food', price: 320 });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.name, 'Club Sandwich');

  const chai = await MenuItem.findOne({ nameKey: 'chai' });
  const patched = await agent.patch(`/api/cafeterias/items/${chai.id}`).send({ price: 70 });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.data.price, 70);
});

test('admin can delete an item and it disappears from the list', async () => {
  const admin = await createAdmin();
  const agent = await agentFor(admin);

  const chai = await MenuItem.findOne({ nameKey: 'chai' });
  const del = await agent.del(`/api/cafeterias/items/${chai.id}`);
  assert.equal(del.status, 200);

  const after = await request(app).get('/api/cafeterias/items').query({ cafeteria: 'C1' });
  assert.ok(!names(after.body).includes('Chai'));
});

test('summary lastUpdated counts unavailable items too, but itemCount and cheapest do not', async () => {
  // Kheer (unavailable) is C4's most recently updated item once we touch it.
  const kheer = await MenuItem.findOne({ nameKey: 'kheer' });
  kheer.price = 150;
  await kheer.save();

  const res = await request(app).get('/api/cafeterias/summary');
  const c4 = res.body.data[3];
  assert.equal(c4.cafeteria, 'C4');
  assert.equal(c4.itemCount, 1); // only Naan is available
  assert.equal(c4.cheapest, null);
  assert.equal(new Date(c4.lastUpdated).getTime(), kheer.updatedAt.getTime());
});

const dish = (extra = {}) => ({ cafeteria: 'C2', name: 'Chai', category: 'Drinks', price: 60, ...extra });

test('a name with invisible characters counts as a duplicate, and spaces are tidied', async () => {
  const admin = await agentFor(await createAdmin());
  assert.equal((await admin.post('/api/cafeterias/items').send(dish())).status, 201);
  assert.equal((await admin.post('/api/cafeterias/items').send(dish({ name: 'Ch​ai' }))).status, 409);
  const spaced = await admin.post('/api/cafeterias/items').send(dish({ name: '  Doodh   Patti  ' }));
  assert.equal(spaced.status, 201);
  assert.equal(spaced.body.data.name, 'Doodh Patti');
});

test('price must be a real number', async () => {
  const admin = await agentFor(await createAdmin());
  for (const price of [true, [50], '0x20', '250']) {
    const res = await admin.post('/api/cafeterias/items').send(dish({ name: `Paratha ${JSON.stringify(price)}`, price }));
    assert.equal(res.status, 400, JSON.stringify(price));
    assert.ok(res.body.error.fields.price);
  }
  assert.equal((await admin.post('/api/cafeterias/items').send(dish({ name: 'Paratha', price: 250 }))).status, 201);
});
