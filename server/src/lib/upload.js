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
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
// Only names made by randomName() are ever deleted, so a crafted URL can't reach another file.
const STORED_NAME = /\/uploads\/([0-9a-f]{32}\.(?:jpg|png|webp))$/;

const randomName = (mimetype) => crypto.randomBytes(16).toString('hex') + TYPES[mimetype];
const notAnImage = () =>
  new HttpError(400, 'VALIDATION', 'Please upload a JPG, PNG or WebP image.', { image: 'Must be a JPG, PNG or WebP image' });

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
    cb(notAnImage());
  },
});

// The type and name come from the browser, so a PDF renamed to .jpg looks like an image. Look at the
// first bytes of the file instead.
function sniffType(head) {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
  if (head.length >= 8 && head.subarray(0, 8).equals(PNG_SIGNATURE)) return 'image/png';
  if (head.length >= 12 && head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

async function readHead(filePath) {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(12), 0, 12, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

// Refuses files that are not really images and fixes the type of real ones with the wrong extension.
async function verifyImage(file) {
  try {
    const type = sniffType(file.buffer ?? (await readHead(file.path)));
    if (!type) throw notAnImage();
    if (type === file.mimetype) return;
    file.mimetype = type;
    if (file.path) {
      const filename = file.filename.replace(/\.[a-z]+$/, TYPES[type]);
      const newPath = path.join(env.uploadsDir, filename);
      await fs.promises.rename(file.path, newPath);
      file.filename = filename;
      file.path = newPath;
    }
  } catch (err) {
    // A failed clean-up must not hide the real reason (for example "not an image").
    if (file.path) {
      await fs.promises.rm(file.path, { force: true }).catch((rmErr) =>
        console.error(`Could not delete refused upload ${file.filename}:`, rmErr.message));
    }
    throw err;
  }
}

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

// Wraps multer so its errors become 400 VALIDATION with fields.image, and checks the file's real type.
// A failed S3 upload is a server problem, so it goes to the error handler unchanged.
function wrap(mw) {
  return (req, res, next) =>
    mw(req, res, (err) => {
      if (err instanceof HttpError) return next(err);
      if (err) {
        const message = err.code === 'LIMIT_FILE_SIZE' ? 'Image must be 2 MB or smaller' : 'Could not read the uploaded image';
        return next(new HttpError(400, 'VALIDATION', message, { image: message }));
      }
      if (!req.file) return next();
      verifyImage(req.file)
        .then(() => (s3 ? putInS3(req.file) : undefined))
        .then(() => next(), next);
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
