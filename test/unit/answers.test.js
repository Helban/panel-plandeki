import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answersTo } from '../../public/js/answers.js';

const valuesFor = (issue) => answersTo({ blocking: true, field: 'widthMm', ...issue }).map(({ value }) => value);

test('a size without a unit is offered in the units that make sense', () => {
  assert.deepEqual(valuesFor({ kind: 'withoutUnit', stated: '4' }), [4000]);
  assert.deepEqual(valuesFor({ kind: 'withoutUnit', stated: '4,5' }), [4500]);
  assert.deepEqual(valuesFor({ kind: 'withoutUnit', stated: '400' }), [4000, 400]);
  assert.deepEqual(valuesFor({ kind: 'withoutUnit', stated: '3500' }), [3500]);
  assert.deepEqual(valuesFor({ kind: 'withoutUnit', stated: '25' }), [25_000, 250]);
});

test('common sizes are offered only for a side that was left out', () => {
  assert.deepEqual(valuesFor({ kind: 'missing' }), [2500, 3000, 3500]);
  assert.deepEqual(valuesFor({ kind: 'unusable', stated: '5000 m' }), []);
  assert.deepEqual(valuesFor({ kind: 'missing', field: 'quantity' }), []);
  assert.deepEqual(valuesFor({ kind: 'missing', field: 'installation' }), [true, false]);
  assert.deepEqual(valuesFor({ kind: 'unlikely', blocking: false }), []);
});
