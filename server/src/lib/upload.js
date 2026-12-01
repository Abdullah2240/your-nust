// Image upload middleware: use imageUpload.single('image'). jpg/png/webp, max 2 MB, random filename.
// The file goes to S3 when S3_BUCKET is set, otherwise to disk. Store uploadUrl(req.file.filename),
// and call deleteUpload(storedUrl) when the post that owns the image is deleted.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import multer from 'multer';
import { env } from '../config/env.js';
import { HttpError } from './http.js';

const TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
// Only names made by randomName() are ever deleted, so a crafted URL can't reach another file.
const STORED_NAME = /\/uploads\/([0-9a-f]{32}\.(?:jpg|png|webp))$/;

const randomName = (mimetype) => crypto.randomBytes(16).toString('hex') + TYPES[mimetype];

// No access keys here: the SDK reads credentials from the EC2 instance role.
const s3 = env.s3Bucket ? new S3Client({ region: env.awsRegion || undefined }) : null;

function createStorage() {
  if (s3) return multer.memoryStorage();
  fs.mkdirSync(env.uploadsDir, { recursive: true });
  return multer.diskStorage({
    destination: env.uploadsDir,
    filename: (_req, file, cb) => cb(null, randomName(file.mimetype)),
  });
}

const multerInstance = multer({
  storage: createStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (TYPES[file.mimetype]) return cb(null, true);
    cb(new HttpError(400, 'VALIDATION', 'Please upload a JPG, PNG or WebP image.', { image: 'Must be a JPG, PNG or WebP image' }));
  },
});

async function putInS3(file) {
  const filename = randomName(file.mimetype);
  await s3.send(new PutObjectCommand({
    Bucket: env.s3Bucket,
    Key: `uploads/${filename}`,
    Body: file.buffer,
    ContentType: file.mimetype,
  }));
  file.filename = filename;
}

// Wraps multer so its errors become 400 VALIDATION with fields.image.
// A failed S3 upload is a server problem, so it goes to the error handler unchanged.
function wrap(mw) {
  return (req, res, next) =>
    mw(req, res, (err) => {
      if (err instanceof HttpError) return next(err);
      if (err) {
        const message = err.code === 'LIMIT_FILE_SIZE' ? 'Image must be 2 MB or smaller' : 'Could not read the uploaded image';
        return next(new HttpError(400, 'VALIDATION', message, { image: message }));
      }
      if (!s3 || !req.file) return next();
      putInS3(req.file).then(() => next(), next);
    });
}

export const imageUpload = {
  single: (field = 'image') => wrap(multerInstance.single(field)),
};

// Public URL for a stored upload: on the asset host (CloudFront) when set, else on this site.
export const uploadUrl = (filename) => `${env.assetBaseUrl}/uploads/${filename}`;

// Removes the image behind a URL made by uploadUrl(). Never throws: a leftover image matters less
// than a delete that fails, so problems are logged.
export async function deleteUpload(imageUrl) {
  const filename = STORED_NAME.exec(imageUrl ?? '')?.[1];
  if (!filename) return;
  try {
    if (s3) await s3.send(new DeleteObjectCommand({ Bucket: env.s3Bucket, Key: `uploads/${filename}` }));
    else await fs.promises.rm(path.join(env.uploadsDir, filename), { force: true });
  } catch (err) {
    console.error(`deleteUpload() failed for ${filename}:`, err.message);
  }
}
