// Writes notifications to the database. These throw on failure; notify.js decides what to do then.
import { Notification } from './notification.model.js';
import { REVIEWERS } from '../../lib/constants.js';
import { User } from '../users/user.model.js';

export async function createForUser({ userId, type, title, body = '', link = '' }) {
  await Notification.create({ user: userId, type, title, body, link });
}

// Reviewers only hear about the queues they can open.
const REVIEWER_LINKS = ['/admin/project-approvals', '/admin/reports'];

export async function createForAdmins({ type, title, body = '', link = '' }) {
  const admins = await User.find({ role: { $in: REVIEWER_LINKS.includes(link) ? REVIEWERS : ['admin'] } }, '_id').lean();
  await Promise.all(admins.map((a) => createForUser({ userId: a._id, type, title, body, link })));
}
