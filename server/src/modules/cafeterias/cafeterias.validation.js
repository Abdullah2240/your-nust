import { z } from 'zod';
import { CAFETERIAS, FOOD_CATEGORIES } from '../../lib/constants.js';

// Invisible characters and doubled spaces would let "Chai" and "Ch\u200Bai" both exist, so the
// name is tidied before it's checked or stored.
const tidyName = (s) => s.normalize('NFKC').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
const name = z.string().transform(tidyName).pipe(z.string()
  .min(2, 'Name must be at least 2 characters')
  .max(60, 'Keep the name under 60 characters'));
// The admin form sends a number, so anything else (true, [50], "0x20") is refused.
const price = z.number({ message: 'Price must be a number' })
  .int('Price must be a whole number in rupees')
  .min(1, 'Price must be at least Rs 1')
  .max(100000, 'That price looks too high');

export const listItemsSchema = z.object({
  cafeteria: z.enum(CAFETERIAS).optional(),
  q: z.string().trim().max(80).optional(),
  category: z.enum(FOOD_CATEGORIES).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z.enum(['price_asc', 'price_desc', 'name']).optional().default('price_asc'),
  includeUnavailable: z.enum(['true', 'false']).optional(),
});

export const createItemSchema = z.object({
  cafeteria: z.enum(CAFETERIAS, { message: 'Pick a cafeteria' }),
  name,
  category: z.enum(FOOD_CATEGORIES, { message: 'Pick a category' }),
  price,
  isAvailable: z.boolean().optional(),
});

export const updateItemSchema = z.object({
  cafeteria: z.enum(CAFETERIAS, { message: 'Pick a cafeteria' }).optional(),
  name: name.optional(),
  category: z.enum(FOOD_CATEGORIES, { message: 'Pick a category' }).optional(),
  price: price.optional(),
  isAvailable: z.boolean().optional(),
});
