import mongoose from 'mongoose';
import { HttpError, ok, paginate } from '../../lib/http.js';
import { escapeRegex } from '../../lib/regex.js';
import { notify, notifyAdmins } from '../notifications/notify.js';
import { InterestRequest } from '../requests/request.model.js';
import { Ride } from './ride.model.js';
import { isRideOwnerOrAdmin, toRideJSON } from './ride.view.js';

const TWO_HOURS = 2 * 60 * 60 * 1000;

async function findRide(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return Ride.findById(id).populate('owner');
}

// GET /api/carpool  (verified members; approved and not removed only)
export async function listRides(req, res) {
  const { kind, frequency, status, q, page = 1, limit = 12 } = req.query;
  const base = { approval: 'approved', isRemoved: false };
  if (kind) base.kind = kind;
  // With no status filter we show rides that can still be joined or are full, not finished or cancelled ones.
  base.status = status || { $in: ['Active', 'Full'] };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    base.$or = [{ origin: rx }, { destination: rx }];
  }

  const oneTimeFilter = { ...base, frequency: 'one-time' };
  // Rides that left more than two hours ago are hidden, whether or not they were marked Completed,
  // unless someone asks for finished rides (Completed or Cancelled).
  if (!status || status === 'Active' || status === 'Full') oneTimeFilter.departAt = { $gte: new Date(Date.now() - TWO_HOURS) };

  const recurringFilter = { ...base, frequency: 'recurring' };
  const safeLimit = Math.min(Math.max(Number(limit) || 12, 1), 50);
  const safePage = Math.max(Number(page) || 1, 1);

  // One-time rides come first (soonest departure), then recurring ones (newest first). Count
  // both, then fetch only the rides on this page, so the work doesn't grow with the total.
  const [oneTimeCount, recurringCount] = await Promise.all([
    frequency === 'recurring' ? 0 : Ride.countDocuments(oneTimeFilter),
    frequency === 'one-time' ? 0 : Ride.countDocuments(recurringFilter),
  ]);
  const start = (safePage - 1) * safeLimit;
  const fromOneTime = Math.max(0, Math.min(safeLimit, oneTimeCount - start));
  const oneTime = fromOneTime
    ? await Ride.find(oneTimeFilter).sort({ departAt: 1, _id: 1 }).skip(start).limit(fromOneTime).populate('owner')
    : [];
  const fromRecurring = safeLimit - oneTime.length;
  const recurring = recurringCount && fromRecurring
    ? await Ride.find(recurringFilter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(Math.max(0, start - oneTimeCount))
      .limit(fromRecurring)
      .populate('owner')
    : [];

  const total = oneTimeCount + recurringCount;
  const items = [...oneTime, ...recurring].map((r) => toRideJSON(r, req.user));
  ok(res, { items, total, page: safePage, pages: Math.max(Math.ceil(total / safeLimit), 1) });
}

// GET /api/carpool/mine
export async function myRides(req, res) {
  const { page, limit } = req.query;
  const result = await paginate(Ride.find({ owner: req.user._id }).sort({ createdAt: -1 }).populate('owner'), { page, limit });
  ok(res, { ...result, items: result.items.map((r) => toRideJSON(r, req.user)) });
}

// GET /api/carpool/:id
export async function getRide(req, res) {
  const ride = await findRide(req.params.id);
  const visible = ride && (isRideOwnerOrAdmin(ride, req.user) || (ride.approval === 'approved' && !ride.isRemoved));
  if (!visible) throw new HttpError(404, 'NOT_FOUND', 'That ride does not exist or is no longer available.');
  ok(res, toRideJSON(ride, req.user));
}

// POST /api/carpool
const MAX_OPEN_RIDES = 5;

export async function createRide(req, res) {
  // Rides go live without review, so one member can't flood the list.
  // Count only rides the list would still show: not rejected, and one-time rides that haven't left.
  const open = await Ride.countDocuments({
    owner: req.user._id,
    isRemoved: false,
    approval: { $ne: 'rejected' },
    status: { $in: ['Active', 'Full'] },
    $or: [{ frequency: 'recurring' }, { departAt: { $gte: new Date(Date.now() - TWO_HOURS) } }],
  });
  if (open >= MAX_OPEN_RIDES) {
    throw new HttpError(409, 'CONFLICT', `You already have ${MAX_OPEN_RIDES} open rides. Complete or cancel one first.`);
  }
  const body = req.body;
  const recurringRide = body.frequency === 'recurring';
  const ride = await Ride.create({
    ...body,
    owner: req.user._id,
    status: 'Active',
    approval: recurringRide ? 'pending' : 'approved',
  });
  if (recurringRide) {
    await notifyAdmins({
      type: 'admin_queue',
      title: 'Recurring ride waiting for approval',
      body: `${ride.displayTitle} by ${req.user.name}`,
      link: '/admin/ride-approvals',
    });
  }
  await ride.populate('owner');
  ok(res, toRideJSON(ride, req.user), 201);
}

// PATCH /api/carpool/:id  (owner: status, seats, notes)
export async function updateRide(req, res) {
  const ride = await findRide(req.params.id);
  if (!ride || ride.isRemoved) throw new HttpError(404, 'NOT_FOUND', 'That ride does not exist.');
  if (String(ride.owner._id) !== String(req.user._id)) throw new HttpError(403, 'FORBIDDEN', 'Only the poster can edit this ride.');
  if (['Completed', 'Cancelled'].includes(ride.status)) {
    throw new HttpError(409, 'CONFLICT', `This ride is already ${ride.status.toLowerCase()}.`);
  }

  const { status, seats, notes } = req.body;
  let saved;
  if (status === 'Cancelled' || status === 'Completed') {
    // Closing a ride only needs it to still be open; a seat taken meanwhile doesn't matter.
    saved = await Ride.findOneAndUpdate(
      { _id: ride._id, status: { $in: ['Active', 'Full'] } },
      { $set: { status, ...(notes !== undefined && { notes }) } },
      { returnDocument: 'after' },
    );
    if (!saved) throw new HttpError(409, 'CONFLICT', 'This ride was already closed.');
  } else {
    const loaded = { seats: ride.seats, status: ride.status };
    const next = { seats: seats ?? ride.seats, status: ride.status, notes: notes ?? ride.notes };
    if (ride.kind === 'offer') {
      // For an offer, "Full" means no seats left, so the two always agree.
      if (status === 'Full') {
        next.seats = 0;
        next.status = 'Full';
      } else if (status === 'Active') {
        if (next.seats === 0) {
          const message = 'Add at least one free seat before reopening this ride.';
          throw new HttpError(400, 'VALIDATION', message, { status: message, seats: message });
        }
        next.status = 'Active';
      } else {
        // The owner didn't send a status, so let the seat count decide.
        next.status = next.seats === 0 ? 'Full' : 'Active';
      }
    } else if (status) {
      next.status = status;
    }
    // Save only if nobody took a seat since we read the ride; otherwise the owner reloads.
    saved = await Ride.findOneAndUpdate(
      { _id: ride._id, seats: loaded.seats, status: loaded.status },
      { $set: next },
      { returnDocument: 'after', runValidators: true },
    );
    if (!saved) throw new HttpError(409, 'CONFLICT', 'Someone just joined this ride. Reload and try again.');
  }
  await saved.populate('owner');

  if (status === 'Cancelled' || status === 'Completed') {
    const approved = await InterestRequest.find({ targetType: 'carpool', targetId: saved._id, status: 'approved' });
    await Promise.all(
      approved.map((r) =>
        notify({
          userId: r.requester,
          type: 'status_update',
          title: `Ride ${saved.displayTitle} was ${status === 'Cancelled' ? 'cancelled' : 'completed'}`.slice(0, 190),
          body: status === 'Cancelled' ? 'The poster cancelled this ride.' : 'The poster marked this ride as completed.',
          link: `/carpool/${saved.id}`,
        }),
      ),
    );
  }
  ok(res, toRideJSON(saved, req.user));
}

// GET /api/carpool/admin/pending
export async function pendingRides(req, res) {
  const { page, limit } = req.query;
  const result = await paginate(Ride.find({ approval: 'pending', isRemoved: false }).sort({ createdAt: 1 }).populate('owner'), { page, limit });
  ok(res, { ...result, items: result.items.map((r) => toRideJSON(r, req.user)) });
}

// PATCH /api/carpool/:id/approval  (admin)
export async function decideRide(req, res) {
  const { decision, reason } = req.body;
  // Claim the decision in one write, so two admins can't both decide it.
  const ride = mongoose.isValidObjectId(req.params.id)
    ? await Ride.findOneAndUpdate(
      { _id: req.params.id, approval: 'pending', isRemoved: false },
      { $set: { approval: decision, rejectionReason: decision === 'rejected' ? reason : '' } },
      { returnDocument: 'after' },
    )
    : null;
  if (!ride) {
    const existing = await findRide(req.params.id);
    if (!existing || existing.isRemoved) throw new HttpError(404, 'NOT_FOUND', 'That ride does not exist.');
    throw new HttpError(409, 'CONFLICT', 'This ride has already been reviewed.');
  }
  await ride.populate('owner');

  await notify({
    userId: ride.owner._id,
    type: decision === 'approved' ? 'post_approved' : 'post_rejected',
    title: decision === 'approved' ? 'Your recurring ride is live' : `Your recurring ride was not approved: ${reason}`.slice(0, 190),
    body: decision === 'approved' ? `${ride.displayTitle} is now visible to members.` : `${ride.displayTitle}: ${reason}`,
    link: `/carpool/${ride.id}`,
  });
  ok(res, toRideJSON(ride, req.user));
}
