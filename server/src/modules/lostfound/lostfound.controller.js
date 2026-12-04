import mongoose from 'mongoose';
import { HttpError, ok, paginate } from '../../lib/http.js';
import { escapeRegex } from '../../lib/regex.js';
import { deleteUpload, uploadUrl } from '../../lib/upload.js';
import { toPublicProfile } from '../users/user.utils.js';
import { LostItem } from './lostItem.model.js';

function isOwner(item, user) {
  if (!user) return false;
  return String(item.owner?._id ?? item.owner) === String(user._id);
}

function isOwnerOrAdmin(item, user) {
  return !!user && (isOwner(item, user) || user.role === 'admin');
}

// The only shape a listing is sent out in. It never carries the owner's email or phone (NFR-5).
export function toItemJSON(item, viewer) {
  const out = {
    id: String(item._id),
    type: item.type,
    itemName: item.itemName,
    description: item.description,
    category: item.category,
    location: item.location,
    date: item.date,
    imageUrl: item.imageUrl || '',
    contactMethod: item.contactMethod,
    status: item.status,
    createdAt: item.createdAt,
    owner: toPublicProfile(item.owner),
    isMine: isOwner(item, viewer),
  };
  // Only the owner and admins are told that a moderator removed the listing.
  if (isOwnerOrAdmin(item, viewer)) out.isRemoved = !!item.isRemoved;
  return out;
}

async function findItem(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return LostItem.findById(id).populate('owner');
}

// Loads a listing the signed-in user owns, or throws the right error.
async function findOwnItem(req) {
  const item = await findItem(req.params.id);
  if (!item) throw new HttpError(404, 'NOT_FOUND', "This listing was removed or doesn't exist.");
  if (!isOwner(item, req.user)) throw new HttpError(403, 'FORBIDDEN', 'Only the person who posted this can change it.');
  return item;
}

// GET /api/lost-found (public). Removed listings are excluded everywhere.
export async function listItems(req, res) {
  const { type, category, status, q, page, limit } = req.query;
  const filter = { isRemoved: false };
  if (type) filter.type = type;
  if (category) filter.category = category;
  if (status !== 'Any') filter.status = status;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ itemName: rx }, { description: rx }, { location: rx }];
  }
  // _id breaks ties so two listings posted in the same second keep a stable order.
  const result = await paginate(LostItem.find(filter).sort({ createdAt: -1, _id: -1 }).populate('owner'), { page, limit });
  ok(res, { ...result, items: result.items.map((i) => toItemJSON(i, req.user)) });
}

// GET /api/lost-found/mine (verified). Your own listings, removed ones included.
export async function myItems(req, res) {
  const { page, limit } = req.query;
  const result = await paginate(
    LostItem.find({ owner: req.user._id }).sort({ createdAt: -1, _id: -1 }).populate('owner'),
    { page, limit },
  );
  ok(res, { ...result, items: result.items.map((i) => toItemJSON(i, req.user)) });
}

// GET /api/lost-found/:id (public). A removed listing is 404 for everyone but its owner and admins.
export async function getItem(req, res) {
  const item = await findItem(req.params.id);
  const visible = item && (!item.isRemoved || isOwnerOrAdmin(item, req.user));
  if (!visible) throw new HttpError(404, 'NOT_FOUND', "This listing was removed or doesn't exist.");
  ok(res, toItemJSON(item, req.user));
}

// POST /api/lost-found (verified, multipart). Published straight away (FR-8).
export async function createItem(req, res) {
  const item = await LostItem.create({
    ...req.body,
    imageUrl: req.file ? uploadUrl(req.file.filename) : '',
    owner: req.user._id,
    status: 'Open',
  });
  res.locals.uploadSaved = true; // the listing now owns the photo (see dropOrphanUpload)
  await item.populate('owner');
  ok(res, toItemJSON(item, req.user), 201);
}

// PATCH /api/lost-found/:id/resolve (owner). Resolving twice changes nothing.
export async function resolveItem(req, res) {
  const item = await findOwnItem(req);
  if (item.status === 'Resolved') return ok(res, toItemJSON(item, req.user));
  // One write, so an owner deleting it at the same moment gets a clean 404 instead of a 500.
  const resolved = await LostItem.findOneAndUpdate(
    { _id: item._id, isRemoved: false, status: 'Open' },
    { $set: { status: 'Resolved' } },
    { returnDocument: 'after' },
  );
  if (resolved) {
    await resolved.populate('owner');
    return ok(res, toItemJSON(resolved, req.user));
  }
  const current = await findItem(req.params.id); // resolved by another tab, or deleted meanwhile
  if (!current) throw new HttpError(404, 'NOT_FOUND', "This listing was removed or doesn't exist.");
  return ok(res, toItemJSON(current, req.user));
}

// DELETE /api/lost-found/:id (owner). Takes the uploaded photo with it, on disk or in S3.
export async function deleteItem(req, res) {
  const item = await findOwnItem(req);
  await item.deleteOne();
  await deleteUpload(item.imageUrl);
  ok(res, { deleted: true });
}
