// Startup refuses an S3 setup that would break image links or the S3 client.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkStorageConfig } from '../src/config/env.js';

test('disk storage needs no S3 settings', () => {
  assert.doesNotThrow(() => checkStorageConfig({}));
  assert.doesNotThrow(() => checkStorageConfig({ S3_BUCKET: '', ASSET_BASE_URL: '' }));
});

test('S3 with region and asset address is accepted', () => {
  assert.doesNotThrow(() => checkStorageConfig({
    S3_BUCKET: 'b', AWS_REGION: 'ap-south-1', ASSET_BASE_URL: 'https://d111111abcdef8.cloudfront.net',
  }));
});

test('S3 without ASSET_BASE_URL refuses to start', () => {
  assert.throws(
    () => checkStorageConfig({ S3_BUCKET: 'b', AWS_REGION: 'ap-south-1' }),
    /S3_BUCKET is set, so ASSET_BASE_URL must be set too/,
  );
});

test('S3 without AWS_REGION or ASSET_BASE_URL names both', () => {
  assert.throws(
    () => checkStorageConfig({ S3_BUCKET: 'b' }),
    /AWS_REGION and ASSET_BASE_URL must be set too/,
  );
});
