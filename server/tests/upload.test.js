// Image uploads in disk mode (no S3_BUCKET): the default for local development and tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { ok } from '../src/lib/http.js';
import { deleteUpload, imageUpload, uploadUrl } from '../src/lib/upload.js';
import { JPEG, PDF, PNG, TEXT, WEBP } from './images.js';

const app = createApp({
  extraRoutes: (a) => a.post('/api/_t/upload', imageUpload.single('image'), (req, res) =>
    ok(res, { filename: req.file.filename, url: uploadUrl(req.file.filename) })),
});

const imgSrc = (res) => res.headers['content-security-policy'].split(';').find((d) => d.startsWith('img-src'));

async function asProduction(overrides, run) {
  const saved = { isProd: env.isProd, assetBaseUrl: env.assetBaseUrl };
  Object.assign(env, { isProd: true }, overrides);
  try {
    await run(createApp());
  } finally {
    Object.assign(env, saved);
  }
}

test('without S3_BUCKET an upload is written to disk and served from /uploads', async () => {
  const bytes = PNG;
  const res = await request(app).post('/api/_t/upload').attach('image', bytes, { filename: 'a.png', contentType: 'image/png' });
  assert.equal(res.status, 200);
  const { filename, url } = res.body.data;
  const file = path.join(env.uploadsDir, filename);
  try {
    assert.match(filename, /^[0-9a-f]{32}\.png$/);
    assert.equal(url, `/uploads/${filename}`);
    assert.deepEqual(fs.readFileSync(file), bytes);
    const served = await request(app).get(url);
    assert.equal(served.status, 200);
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('uploadUrl is relative when ASSET_BASE_URL is not set', () => {
  assert.equal(env.assetBaseUrl, '');
  assert.equal(uploadUrl('abc.jpg'), '/uploads/abc.jpg');
});

test('uploadUrl starts with ASSET_BASE_URL when it is set', () => {
  env.assetBaseUrl = 'https://d111111abcdef8.cloudfront.net';
  try {
    assert.equal(uploadUrl('abc.jpg'), 'https://d111111abcdef8.cloudfront.net/uploads/abc.jpg');
  } finally {
    env.assetBaseUrl = '';
  }
});

test('production CSP allows images only from this site when ASSET_BASE_URL is not set', async () => {
  await asProduction({ assetBaseUrl: '' }, async (prod) => {
    const res = await request(prod).get('/api/health');
    assert.equal(imgSrc(res), "img-src 'self' data: blob:");
  });
});

test('production CSP also allows the ASSET_BASE_URL origin', async () => {
  await asProduction({ assetBaseUrl: 'https://d111111abcdef8.cloudfront.net/media' }, async (prod) => {
    const res = await request(prod).get('/api/health');
    assert.equal(imgSrc(res), "img-src 'self' data: blob: https://d111111abcdef8.cloudfront.net");
  });
});

// Writes a file the way an upload would and returns its path.
function storedFile(filename) {
  fs.mkdirSync(env.uploadsDir, { recursive: true });
  const file = path.join(env.uploadsDir, filename);
  fs.writeFileSync(file, 'stored image');
  return file;
}

test('deleteUpload removes the file behind a stored image URL', async () => {
  const file = storedFile(`${'a'.repeat(32)}.png`);
  try {
    await deleteUpload(uploadUrl(path.basename(file)));
    assert.equal(fs.existsSync(file), false);
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('deleteUpload is quiet when there is no image or the file is already gone', async () => {
  await deleteUpload(undefined);
  await deleteUpload('');
  await deleteUpload(`/uploads/${'b'.repeat(32)}.jpg`);
});

test('deleteUpload ignores anything that is not a stored upload name', async () => {
  const file = storedFile('keep-me.txt');
  try {
    await deleteUpload('/uploads/keep-me.txt');
    await deleteUpload('/uploads/../src/server.js');
    await deleteUpload('/uploads/..%2Fsrc%2Fserver.js');
    assert.equal(fs.existsSync(file), true);
    assert.equal(fs.existsSync(path.join(env.serverRoot, 'src', 'server.js')), true);
  } finally {
    fs.rmSync(file, { force: true });
  }
});

const sendFile = (buffer, filename, contentType) => request(app).post('/api/_t/upload').attach('image', buffer, { filename, contentType });
const filesOnDisk = () => fs.readdirSync(env.uploadsDir).filter((f) => f !== '.gitkeep').sort();

test('a PDF renamed to .jpg is refused and leaves nothing on disk', async () => {
  const before = filesOnDisk();
  const res = await sendFile(PDF, 'holiday.jpg', 'image/jpeg');
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION');
  assert.equal(res.body.error.fields.image, 'Must be a JPG, PNG or WebP image');
  assert.deepEqual(filesOnDisk(), before);
});

test('a text file that claims to be a PNG is refused and leaves nothing on disk', async () => {
  const before = filesOnDisk();
  const res = await sendFile(TEXT, 'notes.png', 'image/png');
  assert.equal(res.status, 400);
  assert.equal(res.body.error.fields.image, 'Must be a JPG, PNG or WebP image');
  assert.deepEqual(filesOnDisk(), before);
});

test('real JPEG, PNG and WebP files are accepted and keep the right extension', async () => {
  const saved = [];
  try {
    for (const [bytes, type, ext] of [[JPEG, 'image/jpeg', '.jpg'], [PNG, 'image/png', '.png'], [WEBP, 'image/webp', '.webp']]) {
      const res = await sendFile(bytes, `photo${ext}`, type);
      assert.equal(res.status, 200, type);
      saved.push(res.body.data.filename);
      assert.ok(res.body.data.filename.endsWith(ext), `${type} saved as ${res.body.data.filename}`);
    }
  } finally {
    for (const f of saved) fs.rmSync(path.join(env.uploadsDir, f), { force: true });
  }
});

test('a real PNG with the wrong extension is accepted and saved as a PNG', async () => {
  const res = await sendFile(PNG, 'photo.jpg', 'image/jpeg');
  assert.equal(res.status, 200);
  const { filename } = res.body.data;
  const file = path.join(env.uploadsDir, filename);
  try {
    assert.match(filename, /^[0-9a-f]{32}\.png$/);
    assert.deepEqual(fs.readFileSync(file), PNG);
    assert.equal((await request(app).get(`/uploads/${filename}`)).headers['content-type'], 'image/png');
  } finally {
    fs.rmSync(file, { force: true });
  }
});
