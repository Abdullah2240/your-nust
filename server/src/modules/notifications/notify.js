// notify() and notifyAdmins(): create in-app notifications. They never throw, so a failed
// notification can't break the action that triggered it; failures are logged.
// Core owns notifications. In any other service these ask core over HTTP instead of writing directly.
import { env } from '../../config/env.js';
import { createForAdmins, createForUser } from './notification.store.js';

const TIMEOUT_MS = 3000;

async function sendToCore(payload) {
  const res = await fetch(`${env.coreUrl}/internal/notifications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Internal-Token': env.internalToken },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`core answered ${res.status}`);
}

const coreIsElsewhere = () => env.service && env.service !== 'core';

export async function notify({ userId, type, title, body = '', link = '' }) {
  try {
    if (coreIsElsewhere()) await sendToCore({ to: 'user', userId: String(userId), type, title, body, link });
    else await createForUser({ userId, type, title, body, link });
  } catch (err) {
    console.error('notify() failed:', err.message);
  }
}

export async function notifyAdmins({ type, title, body = '', link = '' }) {
  try {
    if (coreIsElsewhere()) await sendToCore({ to: 'admins', type, title, body, link });
    else await createForAdmins({ type, title, body, link });
  } catch (err) {
    console.error('notifyAdmins() failed:', err.message);
  }
}
