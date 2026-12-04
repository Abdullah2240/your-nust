// Rules about which posts can take requests, and what happens to the post when a request is accepted.
import mongoose from 'mongoose';
import { HttpError } from '../../lib/http.js';
import { getTarget } from '../../lib/targets.js';
import { InterestRequest } from './request.model.js';

const field = (doc, name) => (typeof doc.get === 'function' ? doc.get(name) : doc[name]);
const conflict = (message) => {
  throw new HttpError(409, 'CONFLICT', message);
};

const NOT_ACCEPTING = 'This post is no longer accepting requests.';

// Someone who was already accepted on a project or ride must not be accepted a second time.
// Each accepted request adds a team member or takes seats, so a repeat would count the same person twice.
// `exceptRequestId` is used when answering a request, so it doesn't count itself.
// A rider on a ride offer may ask again for extra seats (for a friend): each request takes its own
// seats from the count, so nothing is counted twice.
export async function assertNotAlreadyAccepted({ type, targetId, kind, requesterId, exceptRequestId }) {
  if (type !== 'project' && type !== 'carpool') return; // Lost & Found claims change nothing on the item
  if (type === 'carpool' && kind === 'offer') return;
  const filter = { targetType: type, targetId, requester: requesterId, status: 'approved' };
  if (exceptRequestId) filter._id = { $ne: exceptRequestId };
  if (!(await InterestRequest.exists(filter))) return;

  if (type === 'project') conflict('You are already on this team.');
  conflict('You have already been accepted for this ride.');
}

// Throws a 409 explaining why the post can't take more requests; otherwise returns quietly.
export function assertAcceptingRequests(type, target) {
  if (target.isRemoved) conflict(NOT_ACCEPTING);
  const approval = field(target, 'approval');
  if (approval && approval !== 'approved') conflict(NOT_ACCEPTING);

  if (type === 'project') {
    const members = field(target, 'currentMembers');
    const size = field(target, 'teamSize');
    if (typeof members === 'number' && typeof size === 'number' && members >= size) conflict("This project's team is full.");
    if (field(target, 'status') !== 'Open') conflict(NOT_ACCEPTING);
  }
  if (type === 'carpool') {
    const isFullOffer = field(target, 'kind') === 'offer' && (field(target, 'seats') <= 0 || field(target, 'status') === 'Full');
    if (isFullOffer) conflict('This ride is full.');
    if (field(target, 'status') !== 'Active') conflict(NOT_ACCEPTING);
  }
  if (type === 'lostfound' && field(target, 'status') === 'Resolved') conflict(NOT_ACCEPTING);
}

// Applies the side effect of an accepted request. Throws 409 if the post can't take it any more.
// It uses one atomic update so two accepted requests can never take the last seat or spot together.
export async function applyApproval(request) {
  if (request.targetType === 'project' || request.targetType === 'carpool') {
    const kind = request.targetType === 'carpool' ? (await mongoose.models.Ride.findById(request.targetId).select('kind'))?.kind : undefined;
    await assertNotAlreadyAccepted({
      type: request.targetType,
      targetId: request.targetId,
      kind,
      requesterId: request.requester,
      exceptRequestId: request._id,
    });
  }

  if (request.targetType === 'project') {
    const Project = mongoose.models.Project;
    // One write adds the member and closes a now-full team, so an owner edit can't land in between.
    const project = await Project.findOneAndUpdate(
      { _id: request.targetId, isRemoved: false, $expr: { $lt: ['$currentMembers', '$teamSize'] } },
      [
        { $set: { currentMembers: { $add: ['$currentMembers', 1] } } },
        { $set: { status: { $cond: [{ $gte: ['$currentMembers', '$teamSize'] }, 'Closed', '$status'] } } },
      ],
      { returnDocument: 'after', updatePipeline: true },
    );
    if (!project) conflict('Team is full');
    return;
  }

  if (request.targetType === 'carpool') {
    const Ride = mongoose.models.Ride;
    const ride = await Ride.findById(request.targetId);
    if (!ride || ride.isRemoved || ride.status !== 'Active') conflict(NOT_ACCEPTING);
    if (ride.kind === 'offer') {
      // One write takes the seats and marks the ride Full when none are left, so an owner's
      // cancel can't land in between and be overwritten.
      const updated = await Ride.findOneAndUpdate(
        { _id: ride._id, status: 'Active', seats: { $gte: request.seats } },
        [
          { $set: { seats: { $subtract: ['$seats', request.seats] } } },
          { $set: { status: { $cond: [{ $eq: ['$seats', 0] }, 'Full', '$status'] } } },
        ],
        { returnDocument: 'after', updatePipeline: true },
      );
      if (!updated) conflict('Not enough seats left');
    }
    // A "ride needed" post has no seat count to change. Accepting just shares contact details.
    return;
  }

  if (request.targetType === 'lostfound') {
    // A claim can't be accepted once the item is gone, removed by a moderator, or resolved.
    // Accepting only shares contact details; Part B decides when an item becomes resolved.
    const item = await getTarget('lostfound', request.targetId);
    if (!item || item.isRemoved || field(item, 'status') === 'Resolved') conflict(NOT_ACCEPTING);
  }
}
