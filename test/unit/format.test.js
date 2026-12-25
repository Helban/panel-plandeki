import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCorrection } from '../../src/domain/corrections.js';
import { formatMetres, formatMoney, formatSpacing, parseMetres, parseWholeNumber } from '../../public/js/format.js';

const plainSpaces = (text) => text.replace(/\s/g, ' ');

test('money is grouped the Polish way, four digits included', () => {
  assert.equal(plainSpaces(formatMoney(475500)), '4 755,00 zł');
  assert.equal(plainSpaces(formatMoney(5)), '0,05 zł');
});

test('a day is the one in Poland, also for a browser in another time zone', async () => {
  const zone = process.env.TZ;
  try {
    for (const other of ['UTC', 'America/New_York', 'Asia/Tokyo']) {
      process.env.TZ = other;
      // The formats are made when the module loads, so every zone needs a module of its own.
      const { formatDay } = await import(`../../public/js/format.js?${other}`);
      assert.equal(formatDay(Date.parse('2026-12-24T23:30Z')), '25 grudnia 2026', other);
    }
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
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

test('the page and the Worker agree on the largest side and quantity', () => {
  const isAccepted = (field, value) => value !== null && parseCorrection({ field, value }) !== null;
  assert.ok(isAccepted('widthMm', parseMetres('1000')));
  assert.equal(parseMetres('1000,001'), null);
  assert.ok(!isAccepted('widthMm', 1_000_001));
  assert.ok(isAccepted('quantity', parseWholeNumber('10000')));
  assert.equal(parseWholeNumber('10001'), null);
  assert.ok(!isAccepted('quantity', 10_001));
});
