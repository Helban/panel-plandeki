import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkDocument } from '../../src/domain/documents.js';

const MEGABYTE = 1024 * 1024;
const fileOf = (length, beginning = '%PDF-1.7') => {
  const bytes = new Uint8Array(length);
  bytes.set(new TextEncoder().encode(beginning));
  return bytes;
};

test('two megabytes go through, one byte more does not', () => {
  assert.deepEqual(checkDocument(fileOf(2 * MEGABYTE)), {});
  assert.deepEqual(checkDocument(fileOf(2 * MEGABYTE + 1)), { problem: 'documentTooBig' });
});

test('a file is known by its beginning, whatever its name', () => {
  assert.deepEqual(checkDocument(fileOf(5000, `${' '.repeat(200)}%PDF-1.4`)), {});
  for (const other of [fileOf(5000, 'PK\u0003\u0004'), fileOf(5000, `${' '.repeat(2000)}%PDF-1.4`), new Uint8Array(0)]) {
    assert.deepEqual(checkDocument(other), { problem: 'notPdf' });
  }
});
