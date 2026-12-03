import { z } from 'zod';
import { LOST_CATEGORIES } from '../../lib/constants.js';

// Everyone posting is on campus, so "today" means today in Pakistan (UTC+5, no DST).
// Between midnight and 5 am PKT the UTC day is still yesterday, and rejecting the date
// the picker shows would be wrong (review on PR #6).
const PAKISTAN_OFFSET_MS = 5 * 60 * 60 * 1000;

function endOfTodayInPakistan(now = Date.now()) {
  const local = new Date(now + PAKISTAN_OFFSET_MS);
  const endOfDay = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 23, 59, 59, 999);
  return endOfDay - PAKISTAN_OFFSET_MS;
}

const fields = {
  type: z.enum(['Lost', 'Found'], { message: 'Choose whether you lost or found it' }),
  itemName: z
    .string({ message: 'Name the item' })
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Keep the name under 80 characters'),
  description: z.string().trim().max(1000, 'Keep the description under 1000 characters').optional().default(''),
  category: z.enum(LOST_CATEGORIES, { message: 'Pick a category' }),
  location: z
    .string({ message: 'Say where it was' })
    .trim()
    .min(2, 'Where was it? Add a place on campus')
    .max(120, 'Keep the location under 120 characters'),
  date: z.coerce
    .date({ message: 'Pick the date it was lost or found' })
    .refine((d) => d.getTime() <= endOfTodayInPakistan(), 'The date cannot be in the future'),
  contactMethod: z.enum(['email', 'phone'], { message: 'Choose how to share your contact' }).optional().default('email'),
};

export const createItemSchema = z.object(fields);

export const listItemsSchema = z.object({
  type: z.enum(['Lost', 'Found']).optional(),
  category: z.enum(LOST_CATEGORIES).optional(),
  // 'Any' shows Open and Resolved together. Left out, the list shows Open only.
  status: z.enum(['Open', 'Resolved', 'Any']).optional().default('Open'),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).optional(),
});

export const mineSchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).optional(),
});
