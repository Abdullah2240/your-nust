import { Router } from 'express';
import { asyncHandler } from '../../lib/http.js';
import { requireVerified } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { imageUpload } from '../../lib/upload.js';
import { listItemsSchema, mineSchema, createItemSchema } from './lostfound.validation.js';
import { listItems, myItems, getItem, createItem, resolveItem, deleteItem } from './lostfound.controller.js';

const router = Router();

// Fixed paths come before '/:id'.
router.get('/', validate(listItemsSchema, 'query'), asyncHandler(listItems));
router.get('/mine', requireVerified, validate(mineSchema, 'query'), asyncHandler(myItems));
router.get('/:id', asyncHandler(getItem));
// The upload runs after the auth check and before validation, so a guest never uploads anything.
router.post('/', requireVerified, imageUpload.single('image'), validate(createItemSchema), asyncHandler(createItem));
router.patch('/:id/resolve', requireVerified, asyncHandler(resolveItem));
router.delete('/:id', requireVerified, asyncHandler(deleteItem));

export default router;
