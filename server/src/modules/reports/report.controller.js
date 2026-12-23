import { HttpError, ok } from '../../lib/http.js';
import { getTarget } from '../../lib/targets.js';
import { notifyAdmins } from '../notifications/notify.js';
import { Report } from './report.model.js';

// POST /api/reports (verified members). Resolved posts can still be reported (FR-11).
export async function createReport(req, res) {
  const { targetType, targetId, reason, details } = req.body;
  const target = await getTarget(targetType, targetId);
  if (!target || target.isRemoved) throw new HttpError(404, 'NOT_FOUND', 'That post no longer exists.');
  // Same rule as the detail pages: a post still waiting for review (or rejected) is only visible
  // to its owner, so nobody else can report it. Lost & Found posts have no approval step.
  const approval = typeof target.get === 'function' ? target.get('approval') : target.approval;
  const isOwner = String(target.owner) === String(req.user._id);
  if (approval && approval !== 'approved' && !isOwner) throw new HttpError(404, 'NOT_FOUND', 'That post no longer exists.');

  const duplicate = await Report.exists({ reporter: req.user._id, targetType, targetId: target._id, status: 'open' });
  if (duplicate) throw new HttpError(409, 'CONFLICT', "You've already reported this post. An admin will review it.");

  const report = await Report.create({ reporter: req.user._id, targetType, targetId: target._id, reason, details });
  await notifyAdmins({
    type: 'admin_queue',
    title: 'A post was reported',
    body: `"${target.displayTitle ?? 'A post'}" was reported as ${reason}.`,
    link: '/admin/reports',
  });
  ok(res, report, 201);
}
