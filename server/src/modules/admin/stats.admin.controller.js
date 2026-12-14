import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { ok } from '../../lib/http.js';
import { getFromService } from '../../lib/internal.js';

// Counts documents of a model that may not be merged yet (returns 0 until it is).
function count(modelName, filter = {}) {
  const Model = mongoose.models[modelName];
  return Model ? Model.countDocuments(filter) : Promise.resolve(0);
}

// The figures that belong to campus and matching. In one process they are counted here. As three
// services, core asks the service that owns them; if that service is down its figures come back as
// null and are listed in `unavailable`, so the dashboard shows a dash instead of a wrong zero.
const OWNED = {
  campus: { keys: ['lostOpen', 'menuItems'], url: () => env.campusUrl },
  matching: { keys: ['pendingProjects', 'pendingRides'], url: () => env.matchingUrl },
};

const localCounts = {
  lostOpen: () => count('LostItem', { status: 'Open', isRemoved: { $ne: true } }),
  menuItems: () => count('MenuItem'),
  pendingProjects: () => count('Project', { approval: 'pending', isRemoved: { $ne: true } }),
  pendingRides: () => count('Ride', { approval: 'pending', isRemoved: { $ne: true } }),
};

async function ownedBy(name, { keys, url }) {
  const baseUrl = url();
  if (!baseUrl) {
    const values = await Promise.all(keys.map((key) => localCounts[key]()));
    return { values: Object.fromEntries(keys.map((key, i) => [key, values[i]])), unavailable: [] };
  }
  try {
    const data = await getFromService(baseUrl, '/internal/counts');
    return { values: Object.fromEntries(keys.map((key) => [key, data[key]])), unavailable: [] };
  } catch (err) {
    console.error(`stats: ${name} unavailable: ${err.message}`);
    return { values: Object.fromEntries(keys.map((key) => [key, null])), unavailable: keys };
  }
}

// GET /api/admin/stats
export async function getStats(_req, res) {
  const [users, verifiedUsers, openReports, campus, matching] = await Promise.all([
    count('User'),
    count('User', { isVerified: true }),
    count('Report', { status: 'open' }),
    ownedBy('campus', OWNED.campus),
    ownedBy('matching', OWNED.matching),
  ]);
  const unavailable = [...campus.unavailable, ...matching.unavailable];
  ok(res, {
    users,
    verifiedUsers,
    openReports,
    ...matching.values,
    ...campus.values,
    ...(unavailable.length ? { unavailable } : {}),
  });
}
