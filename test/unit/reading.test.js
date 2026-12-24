import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCorrection } from '../../src/domain/corrections.js';
import { lineIssues } from '../../src/domain/line-issues.js';
import { linesFromReading } from '../../src/domain/reading.js';
import { samplePanel, sampleRecords } from '../../src/domain/sample-data.js';
import { SAMPLE_READINGS } from '../../src/domain/sample-readings.js';
import { toMillimetres } from '../../src/domain/units.js';

const NOW = Date.UTC(2026, 11, 23, 12);
const TARPAULIN = { unit: 'm2', priceNet: 4500 };
const BODY = 'Prosimy o 6 sztuk 4 x 3 m, szare.';
const complete = {
  quantity: 6, widthMm: 4000, heightMm: 3000, installation: false, sourceText: '6 sztuk 4 x 3 m',
};
const issuesOf = (change, item = TARPAULIN) =>
  lineIssues({ ...complete, ...change }, item, BODY).map(({ kind, field, blocking }) => `${kind} ${field}${blocking ? ' !' : ''}`);

test('sizes become whole millimetres, and a size without a unit is unknown', () => {
  assert.equal(toMillimetres({ value: 3.5, unit: 'm' }), 3500);
  assert.equal(toMillimetres({ value: 50, unit: 'cm' }), 500);
  assert.equal(toMillimetres({ value: 1.005, unit: 'm' }), 1005);
  assert.equal(toMillimetres({ value: 4, unit: 'BRAK' }), null);
  assert.equal(toMillimetres({ value: null, unit: 'm' }), null);
});

test('a complete line has nothing to look at', () => {
  assert.deepEqual(issuesOf({}), []);
});

test('whatever the price needs and the client left out blocks the price', () => {
  assert.deepEqual(issuesOf({ heightMm: null }), ['missing heightMm !']);
  assert.deepEqual(issuesOf({ quantity: null, installation: null }), ['missing quantity !', 'missing installation !']);
  assert.deepEqual(issuesOf({}, null), ['notInCatalogue catalogueCode !']);
  assert.deepEqual(issuesOf({ widthMm: null, heightMm: null }, { unit: 'piece' }), []);
});

test('an unlikely number and words that are not in the message ask for a second look', () => {
  assert.deepEqual(issuesOf({ widthMm: 400_000 }), ['unlikely widthMm']);
  assert.deepEqual(issuesOf({ heightMm: 30 }), ['unlikely heightMm']);
  assert.deepEqual(issuesOf({ quantity: 6000 }), ['unlikely quantity']);
  assert.deepEqual(issuesOf({ sourceText: '12 sztuk' }), ['sourceNotFound sourceText']);
  assert.deepEqual(issuesOf({ sourceText: ' ' }), ['sourceNotFound sourceText']);
  assert.deepEqual(issuesOf({ sourceText: '6 SZTUK\n4 x 3 m' }), []);
});

test('the last number that looks normal and the first that does not', () => {
  assert.deepEqual(issuesOf({ widthMm: 200, heightMm: 30_000, quantity: 200 }), []);
  assert.deepEqual(issuesOf({ widthMm: 199 }), ['unlikely widthMm']);
  assert.deepEqual(issuesOf({ heightMm: 30_001 }), ['unlikely heightMm']);
  assert.deepEqual(issuesOf({ quantity: 201 }), ['unlikely quantity']);
});

test('a code from outside the catalogue is no match', () => {
  const item = { ...SAMPLE_READINGS.wiata.items[0], catalogueCode: 'PL-999' };
  assert.equal(linesFromReading('wiata', { items: [item] }, ['PL-650'])[0].catalogue_code, null);
});

test('sample readings quote their messages and miss only the height of the gate', () => {
  const records = sampleRecords(NOW);
  for (const enquiry of records.enquiries) {
    const lines = linesFromReading(enquiry.id, SAMPLE_READINGS[enquiry.id], records.catalogue_items.map(({ code }) => code));
    for (const line of lines) assert.ok(enquiry.body.includes(line.source_text), line.source_text);
  }
  for (const enquiry of samplePanel(NOW).enquiries.filter(({ status }) => status === 'read')) {
    assert.deepEqual(enquiry.lines.flatMap(({ issues }) => issues), [], enquiry.id);
    assert.ok(enquiry.total.net > 0);
  }
});

test('a correction takes only our fields and sensible values', () => {
  assert.deepEqual(parseCorrection({ field: 'heightMm', value: 3000 }), { field: 'heightMm', column: 'height_mm', stored: 3000 });
  assert.deepEqual(parseCorrection({ field: 'installation', value: false }), { field: 'installation', column: 'installation', stored: 0 });
  for (const value of [0, -1, 2.5, '3000', null, Infinity, 1_000_001]) {
    assert.equal(parseCorrection({ field: 'heightMm', value }), null, String(value));
  }
  assert.equal(parseCorrection({ field: 'installation', value: 1 }), null);
  for (const field of ['price_net', 'constructor', 'height_mm = 1; --', undefined]) {
    assert.equal(parseCorrection({ field, value: 1 }), null, String(field));
  }
});
