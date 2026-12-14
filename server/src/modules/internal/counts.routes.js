// GET /internal/counts: each service reports the numbers it owns, so core never reads another
// service's collections for the admin dashboard. Only callers that know INTERNAL_TOKEN get in.
import { Router } from 'express';
import { asyncHandler, ok } from '../../lib/http.js';
import { requireInternalToken } from '../../lib/internal.js';
import { MenuItem } from '../cafeterias/menuItem.model.js';
import { LostItem } from '../lostfound/lostItem.model.js';
import { Project } from '../projects/project.model.js';
import { Ride } from '../carpool/ride.model.js';

export const campusCounts = Router();
campusCounts.use(requireInternalToken);
campusCounts.get('/counts', asyncHandler(async (_req, res) => {
  const [lostOpen, menuItems] = await Promise.all([
    LostItem.countDocuments({ status: 'Open', isRemoved: { $ne: true } }),
    MenuItem.countDocuments(),
  ]);
  ok(res, { lostOpen, menuItems });
}));

export const matchingCounts = Router();
matchingCounts.use(requireInternalToken);
matchingCounts.get('/counts', asyncHandler(async (_req, res) => {
  const [pendingProjects, pendingRides] = await Promise.all([
    Project.countDocuments({ approval: 'pending', isRemoved: { $ne: true } }),
    Ride.countDocuments({ approval: 'pending', isRemoved: { $ne: true } }),
  ]);
  ok(res, { pendingProjects, pendingRides });
}));
