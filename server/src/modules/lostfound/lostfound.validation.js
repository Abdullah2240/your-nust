import { z } from 'zod';
import { LOST_CATEGORIES } from '../../lib/constants.js';

// Compares calendar days in UTC, so "today" is always allowed and "tomorrow" never is,
// whatever the hour the form is submitted at.
const utcDay = (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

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
    .refine((d) => utcDay(d) <= utcDay(new Date()), 'The date cannot be in the future'),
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
