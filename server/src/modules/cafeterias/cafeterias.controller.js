import mongoose from 'mongoose';
import { HttpError, ok } from '../../lib/http.js';
import { escapeRegex } from '../../lib/regex.js';
import { CAFETERIAS } from '../../lib/constants.js';
import { MenuItem } from './menuItem.model.js';

// Categories that never count as the "cheapest meal" on the compare strip: sides, snacks,
// sweets and drinks are not a meal on their own.
const NON_MEAL_CATEGORIES = ['Drinks', 'Breads', 'Snacks', 'Desserts'];

// Market-rate dishes have no price, so both price sorts put them after the priced ones.
const SORTS = {
  price_asc: { marketRate: 1, price: 1, name: 1 },
  price_desc: { marketRate: 1, price: -1, name: 1 },
  name: { name: 1 },
};

function toItemJSON(item) {
  return {
    id: item.id,
    cafeteria: item.cafeteria,
    name: item.name,
    category: item.category,
    price: item.price,
    marketRate: item.marketRate,
    isAvailable: item.isAvailable,
    updatedAt: item.updatedAt,
  };
}

async function findItemOr404(id) {
  const item = mongoose.isValidObjectId(id) ? await MenuItem.findById(id) : null;
  if (!item) throw new HttpError(404, 'NOT_FOUND', 'That menu item no longer exists.');
  return item;
}

// Throws 409 when another item in the same cafeteria already uses this name.
async function assertNoDuplicate(cafeteria, name, exceptId) {
  const nameKey = name.toLowerCase().trim();
  const clash = await MenuItem.exists({
    cafeteria, nameKey, ...(exceptId ? { _id: { $ne: exceptId } } : {}),
  });
  if (clash) throw new HttpError(409, 'CONFLICT', `This dish already exists in ${cafeteria}.`, { name: `This dish already exists in ${cafeteria}` });
}

// GET /api/cafeterias/items (public). Guests and members only see available items.
export async function listItems(req, res) {
  const { cafeteria, q, category, minPrice, maxPrice, sort, includeUnavailable } = req.query;
  const filter = {};
  if (cafeteria) filter.cafeteria = cafeteria;
  if (category) filter.category = category;
  if (q) filter.name = new RegExp(escapeRegex(q), 'i');
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.price = {};
    // Both ends are inclusive, so ?maxPrice=50 includes a Rs 50 dish.
    if (minPrice !== undefined) filter.price.$gte = minPrice;
    if (maxPrice !== undefined) filter.price.$lte = maxPrice;
  }
  const isAdmin = req.user?.role === 'admin';
  if (!(isAdmin && includeUnavailable === 'true')) filter.isAvailable = true;

  const items = await MenuItem.find(filter).sort(SORTS[sort]);
  ok(res, items.map(toItemJSON));
}

// GET /api/cafeterias/summary (public). One row per cafeteria, always C1..C3 in order.
export async function summary(_req, res) {
  const items = await MenuItem.find({});
  const rows = CAFETERIAS.map((cafeteria) => {
    const own = items.filter((i) => i.cafeteria === cafeteria);
    const available = own.filter((i) => i.isAvailable);
    const meals = available.filter((i) => !NON_MEAL_CATEGORIES.includes(i.category) && !i.marketRate);
    const cheapest = meals.reduce((best, i) => (best && best.price <= i.price ? best : i), null);
    // lastUpdated looks at every item, hidden ones included, so hiding a dish still moves the date.
    const lastUpdated = own.reduce((latest, i) => (latest && latest > i.updatedAt ? latest : i.updatedAt), null);
    return {
      cafeteria,
      itemCount: available.length,
      lastUpdated,
      cheapest: cheapest ? { name: cheapest.name, price: cheapest.price } : null,
    };
  });
  ok(res, rows);
}

// POST /api/cafeterias/items (admin).
export async function createItem(req, res) {
  const { cafeteria, name } = req.body;
  await assertNoDuplicate(cafeteria, name);
  const item = await MenuItem.create(req.body);
  ok(res, toItemJSON(item), 201);
}

// PATCH /api/cafeterias/items/:id (admin). Accepts any subset of the fields.
export async function updateItem(req, res) {
  const item = await findItemOr404(req.params.id);
  const cafeteria = req.body.cafeteria ?? item.cafeteria;
  const name = req.body.name ?? item.name;
  await assertNoDuplicate(cafeteria, name, item._id);
  // Giving a market-rate dish a price makes it a normally priced dish again.
  if (req.body.price != null && req.body.marketRate === undefined) req.body.marketRate = false;
  item.set(req.body);
  await item.save();
  ok(res, toItemJSON(item));
}

// DELETE /api/cafeterias/items/:id (admin).
export async function deleteItem(req, res) {
  const item = await findItemOr404(req.params.id);
  await item.deleteOne();
  ok(res, { deleted: true });
}
