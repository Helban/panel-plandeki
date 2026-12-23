import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import texts from '../../public/js/texts/pl.js';
import { ENQUIRY_STATUSES } from '../../src/domain/enquiry-status.js';

const sources = (directory) => readdirSync(directory, { recursive: true })
  .filter((file) => file.endsWith('.js'))
  .map((file) => readFileSync(`${directory}/${file}`, 'utf8'))
  .join('\n');

test('every enquiry status has a name', () => {
  assert.deepEqual(Object.keys(texts.statuses).toSorted(), ENQUIRY_STATUSES.toSorted());
});

test('every error code the Worker sends has a sentence, and no sentence is left over', () => {
  const worker = sources('src');
  const sent = [
    ...worker.matchAll(/new ApiError\(\d+, '(\w+)'\)/g),
    ...worker.matchAll(/error: '(\w+)'/g),
    ...worker.matchAll(/new Refusal\('(\w+)'\)/g),
  ].map((match) => match[1]);
  assert.deepEqual([...new Set(sent)].toSorted(), Object.keys(texts.errors).toSorted());
});
