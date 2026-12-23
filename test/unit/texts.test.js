import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import texts from '../../public/js/texts/pl.js';
import { samplePanel } from '../../src/domain/sample-data.js';

const sources = (directory) => readdirSync(directory, { recursive: true })
  .filter((file) => file.endsWith('.js'))
  .map((file) => readFileSync(`${directory}/${file}`, 'utf8'))
  .join('\n');

test('every status, reading origin and issue the Worker can send has a text', () => {
  const { enquiries } = samplePanel(0);
  for (const { status, readingOrigin } of enquiries) {
    assert.ok(texts.statuses[status], status);
    if (readingOrigin) assert.ok(texts.readingOrigins[readingOrigin], readingOrigin);
  }
  const kinds = [...sources('src').matchAll(/kind: '(\w+)'/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(kinds)].toSorted(), Object.keys(texts.issues).toSorted());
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
