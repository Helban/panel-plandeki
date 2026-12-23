import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatMetres, formatMoney, formatSpacing, parseMetres, parseWholeNumber } from '../../public/js/format.js';

const plainSpaces = (text) => text.replace(/\s/g, ' ');

test('money is grouped the Polish way, four digits included', () => {
  assert.equal(plainSpaces(formatMoney(475500)), '4 755,00 zł');
  assert.equal(plainSpaces(formatMoney(5)), '0,05 zł');
});

test('metres are typed with a comma or a dot and come back the same', () => {
  assert.equal(parseMetres('3,5'), 3500);
  assert.equal(parseMetres(' 3.5 '), 3500);
  assert.equal(formatMetres(3500), '3,5');
  assert.equal(formatMetres(1005), '1,005');
});

test('eyelet spacing is said in centimetres below a metre', () => {
  assert.equal(formatSpacing(500), '50 cm');
  assert.equal(formatSpacing(1000), '1 m');
});

test('anything that is not a plain positive number is refused', () => {
  for (const typed of ['', '0', '-3', '3 m', '3,5555', '1e3', 'trzy', '1000,001']) assert.equal(parseMetres(typed), null, typed);
  for (const typed of ['', '0', '2,5', '-1', '10001']) assert.equal(parseWholeNumber(typed), null, typed);
});
