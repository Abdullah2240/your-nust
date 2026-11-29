// Rules about which posts can take requests, and what happens to the post when a request is accepted.
import mongoose from 'mongoose';
import { HttpError } from '../../lib/http.js';
import { getTarget } from '../../lib/targets.js';

const field = (doc, name) => (typeof doc.get === 'function' ? doc.get(name) : doc[name]);
const conflict = (message) => {
  throw new HttpError(409, 'CONFLICT', message);
};

const NOT_ACCEPTING = 'This post is no longer accepting requests.';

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
  if (request.targetType === 'project') {
    const Project = mongoose.models.Project;
    const project = await Project.findOneAndUpdate(
      { _id: request.targetId, isRemoved: false, $expr: { $lt: ['$currentMembers', '$teamSize'] } },
      { $inc: { currentMembers: 1 } },
      { returnDocument: 'after' },
    );
    if (!project) conflict('Team is full');
    if (project.currentMembers >= project.teamSize) {
      await Project.updateOne({ _id: project._id }, { $set: { status: 'Closed' } });
    }
    return;
  }

  if (request.targetType === 'carpool') {
    const Ride = mongoose.models.Ride;
    const ride = await Ride.findById(request.targetId);
    if (!ride || ride.isRemoved || ride.status !== 'Active') conflict(NOT_ACCEPTING);
    if (ride.kind === 'offer') {
      const updated = await Ride.findOneAndUpdate(
        { _id: ride._id, status: 'Active', seats: { $gte: request.seats } },
        { $inc: { seats: -request.seats } },
        { returnDocument: 'after' },
      );
      if (!updated) conflict('Not enough seats left');
      if (updated.seats === 0) await Ride.updateOne({ _id: updated._id }, { $set: { status: 'Full' } });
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
