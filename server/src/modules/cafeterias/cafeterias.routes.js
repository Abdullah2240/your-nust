import { Router } from 'express';
import { asyncHandler } from '../../lib/http.js';
import { requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { listItemsSchema, createItemSchema, updateItemSchema } from './cafeterias.validation.js';
import { listItems, summary, createItem, updateItem, deleteItem } from './cafeterias.controller.js';

const router = Router();

router.get('/items', validate(listItemsSchema, 'query'), asyncHandler(listItems));
router.get('/summary', asyncHandler(summary));
router.post('/items', requireRole('admin'), validate(createItemSchema), asyncHandler(createItem));
router.patch('/items/:id', requireRole('admin'), validate(updateItemSchema), asyncHandler(updateItem));
router.delete('/items/:id', requireRole('admin'), asyncHandler(deleteItem));

export default router;
