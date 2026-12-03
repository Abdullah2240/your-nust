// Image uploads in S3 mode. The S3 client is mocked, so nothing talks to AWS.
// The settings must be in place before the app is loaded, hence the dynamic imports.
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { PDF, PNG, WEBP } from './images.js';

process.env.S3_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.ASSET_BASE_URL = 'https://d111111abcdef8.cloudfront.net/';

const send = mock.method(S3Client.prototype, 'send', async () => ({}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { ok } = await import('../src/lib/http.js');
const { deleteUpload, imageUpload, uploadUrl, MAX_IMAGE_BYTES } = await import('../src/lib/upload.js');

const app = createApp({
  extraRoutes: (a) => a.post('/api/_t/upload', imageUpload.single('image'), (req, res) =>
    ok(res, { filename: req.file?.filename ?? null, url: req.file ? uploadUrl(req.file.filename) : null })),
});

const bytes = WEBP;
const upload = (buffer, contentType, filename = 'a.png') =>
  request(app).post('/api/_t/upload').attach('image', buffer, { filename, contentType });

beforeEach(() => send.mock.resetCalls());

test('an upload goes to S3 under uploads/ with its content type', async () => {
  const res = await upload(bytes, 'image/webp', 'photo.webp');
  assert.equal(res.status, 200);
  const { filename, url } = res.body.data;
  assert.match(filename, /^[0-9a-f]{32}\.webp$/);
  assert.equal(url, `https://d111111abcdef8.cloudfront.net/uploads/${filename}`);

  assert.equal(send.mock.callCount(), 1);
  const command = send.mock.calls[0].arguments[0];
  assert.ok(command instanceof PutObjectCommand);
  assert.equal(command.input.Bucket, 'test-bucket');
  assert.equal(command.input.Key, `uploads/${filename}`);
  assert.equal(command.input.ContentType, 'image/webp');
  assert.deepEqual(command.input.Body, bytes);
  assert.equal(fs.existsSync(path.join(env.uploadsDir, filename)), false);
});

test('a wrong file type is rejected the same way and never reaches S3', async () => {
  const res = await upload(bytes, 'text/plain', 'notes.txt');
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION');
  assert.equal(res.body.error.fields.image, 'Must be a JPG, PNG or WebP image');
  assert.equal(send.mock.callCount(), 0);
});

test('an oversized image is rejected the same way and never reaches S3', async () => {
  const res = await upload(Buffer.alloc(MAX_IMAGE_BYTES + 1), 'image/png');
  assert.equal(res.status, 400);
  assert.equal(res.body.error.fields.image, 'Image must be 2 MB or smaller');
  assert.equal(send.mock.callCount(), 0);
});

test('a request without a file passes straight through', async () => {
  const res = await request(app).post('/api/_t/upload').field('note', 'no image');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.filename, null);
  assert.equal(send.mock.callCount(), 0);
});

test('an S3 failure is a generic 500, not a validation error', async () => {
  send.mock.mockImplementationOnce(async () => { throw new Error('AccessDenied for arn:aws:iam::secret'); });
  const original = console.error;
  console.error = () => {};
  try {
    const res = await upload(bytes, 'image/png');
    assert.equal(res.status, 500);
    assert.equal(res.body.error.code, 'SERVER_ERROR');
    assert.ok(!JSON.stringify(res.body).includes('AccessDenied'));
  } finally {
    console.error = original;
  }
});

test('/uploads is not served from disk', async () => {
  fs.mkdirSync(env.uploadsDir, { recursive: true });
  const file = path.join(env.uploadsDir, 'left-on-disk-s3-test.txt');
  fs.writeFileSync(file, 'local file');
  try {
    const res = await request(app).get('/uploads/left-on-disk-s3-test.txt');
    assert.equal(res.status, 404);
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('deleteUpload removes the S3 object behind a stored CloudFront URL', async () => {
  const filename = `${'c'.repeat(32)}.jpg`;
  await deleteUpload(uploadUrl(filename));
  assert.equal(send.mock.callCount(), 1);
  const command = send.mock.calls[0].arguments[0];
  assert.ok(command instanceof DeleteObjectCommand);
  assert.equal(command.input.Bucket, 'test-bucket');
  assert.equal(command.input.Key, `uploads/${filename}`);
});

test('deleteUpload never calls S3 for a name it did not create', async () => {
  await deleteUpload('https://d111111abcdef8.cloudfront.net/uploads/../private/key.pem');
  await deleteUpload(undefined);
  assert.equal(send.mock.callCount(), 0);
});

test('a failed S3 delete is logged and does not throw', async () => {
  send.mock.mockImplementationOnce(async () => { throw new Error('AccessDenied'); });
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args.join(' '));
  try {
    await deleteUpload(uploadUrl(`${'d'.repeat(32)}.webp`));
  } finally {
    console.error = original;
  }
  assert.match(logged.join('\n'), /AccessDenied/);
});

test('a PDF renamed to .jpg never reaches S3', async () => {
  const res = await upload(PDF, 'image/jpeg', 'holiday.jpg');
  assert.equal(res.status, 400);
  assert.equal(res.body.error.fields.image, 'Must be a JPG, PNG or WebP image');
  assert.equal(send.mock.callCount(), 0);
});

test('a real PNG with the wrong extension is stored in S3 as a PNG', async () => {
  const res = await upload(PNG, 'image/jpeg', 'photo.jpg');
  assert.equal(res.status, 200);
  assert.match(res.body.data.filename, /^[0-9a-f]{32}\.png$/);
  const command = send.mock.calls[0].arguments[0];
  assert.equal(command.input.Key, `uploads/${res.body.data.filename}`);
  assert.equal(command.input.ContentType, 'image/png');
});
