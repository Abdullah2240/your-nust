import mongoose from 'mongoose';
import { HttpError, ok, paginate } from '../../lib/http.js';
import { TARGETS, getTarget } from '../../lib/targets.js';
import { notify } from '../notifications/notify.js';
import { Report } from '../reports/report.model.js';
import { toPublicProfile } from '../users/user.utils.js';

function targetSummary(type, doc) {
  if (!doc) return null;
  const id = String(doc._id);
  return { type, id, title: doc.displayTitle ?? '', link: TARGETS[type].path(id), isRemoved: !!doc.isRemoved };
}

// GET /api/admin/reports?status=open|dismissed|actioned|all
export async function listReports(req, res) {
  const { status, page, limit } = req.query;
  const filter = status === 'all' ? {} : { status };
  const result = await paginate(
    Report.find(filter).sort({ createdAt: status === 'open' ? 1 : -1 }).populate('reporter'),
    { page, limit },
  );
  const items = await Promise.all(
    result.items.map(async (r) => ({
      id: String(r._id),
      targetType: r.targetType,
      reason: r.reason,
      details: r.details,
      status: r.status,
      createdAt: r.createdAt,
      reviewedAt: r.reviewedAt,
      reporter: toPublicProfile(r.reporter),
      target: targetSummary(r.targetType, await getTarget(r.targetType, r.targetId)),
    })),
  );
  ok(res, { ...result, items });
}

// PATCH /api/admin/reports/:id { action: 'dismiss' | 'remove' }
export async function decideReport(req, res) {
  const reviewed = { reviewedBy: req.user._id, reviewedAt: new Date() };
  const status = req.body.action === 'dismiss' ? 'dismissed' : 'actioned';
  // Claim the report in one write before acting, so two admins can't decide it differently.
  const report = mongoose.isValidObjectId(req.params.id)
    ? await Report.findOneAndUpdate({ _id: req.params.id, status: 'open' }, { $set: { status, ...reviewed } }, { returnDocument: 'after' })
    : null;
  if (!report) {
    const exists = mongoose.isValidObjectId(req.params.id) && (await Report.exists({ _id: req.params.id }));
    if (!exists) throw new HttpError(404, 'NOT_FOUND', 'Report not found');
    throw new HttpError(409, 'CONFLICT', 'This report has already been reviewed.');
  }
  if (status === 'dismissed') return ok(res, report);

  const target = await getTarget(report.targetType, report.targetId);
  if (target) {
    // Only the call that actually removes the post tells the owner.
    const removed = await target.constructor.updateOne({ _id: target._id, isRemoved: false }, { $set: { isRemoved: true } });
    if (removed.modifiedCount) {
      await notify({
        userId: target.owner,
        type: 'moderation',
        title: 'Your post was removed by a moderator',
        body: `"${target.displayTitle ?? 'Your post'}" was reported and removed. Contact the admins if you think this is a mistake.`,
        link: TARGETS[report.targetType].path(String(target._id)),
      });
    }
  }
  await Report.updateMany(
    { targetType: report.targetType, targetId: report.targetId, status: 'open' },
    { $set: { status: 'actioned', ...reviewed } },
  );
  ok(res, await Report.findById(report._id));
}
