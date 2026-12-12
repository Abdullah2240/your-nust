// Writes notifications to the database. These throw on failure; notify.js decides what to do then.
import { Notification } from './notification.model.js';
import { User } from '../users/user.model.js';

export async function createForUser({ userId, type, title, body = '', link = '' }) {
  await Notification.create({ user: userId, type, title, body, link });
}

export async function createForAdmins({ type, title, body = '', link = '' }) {
  const admins = await User.find({ role: 'admin' }, '_id').lean();
  await Promise.all(admins.map((a) => createForUser({ userId: a._id, type, title, body, link })));
}
