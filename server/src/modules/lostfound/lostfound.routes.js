import { Router } from 'express';
import { asyncHandler } from '../../lib/http.js';
import { requireVerified } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { deleteUpload, imageUpload, uploadUrl } from '../../lib/upload.js';
import { listItemsSchema, mineSchema, createItemSchema } from './lostfound.validation.js';
import { listItems, myItems, getItem, createItem, resolveItem, deleteItem } from './lostfound.controller.js';

const router = Router();

// The photo is stored before validation runs, so a rejected post would leave the file
// behind (on disk in development, in the bucket in production). Clean it up, then pass
// the original error on untouched.
// Once the listing is saved it points at the photo, so a later error must not delete it.
function dropOrphanUpload(err, req, res, next) {
  if (!req.file || res.locals.uploadSaved) return next(err);
  // deleteUpload never throws, and the error is passed on either way.
  return Promise.resolve(deleteUpload(uploadUrl(req.file.filename))).finally(() => next(err));
}

// Fixed paths come before '/:id'.
router.get('/', validate(listItemsSchema, 'query'), asyncHandler(listItems));
router.get('/mine', requireVerified, validate(mineSchema, 'query'), asyncHandler(myItems));
router.get('/:id', asyncHandler(getItem));
// The upload runs after the auth check and before validation, so a guest never uploads anything.
router.post(
  '/',
  requireVerified,
  imageUpload.single('image'),
  validate(createItemSchema),
  asyncHandler(createItem),
  dropOrphanUpload,
);
router.patch('/:id/resolve', requireVerified, asyncHandler(resolveItem));
router.delete('/:id', requireVerified, asyncHandler(deleteItem));

export default router;
