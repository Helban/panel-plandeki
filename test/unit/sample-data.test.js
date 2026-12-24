import assert from 'node:assert/strict';
import { test } from 'node:test';
import { samplePanel, sampleRecords } from '../../src/domain/sample-data.js';

const NOW = Date.UTC(2026, 11, 23, 12);
const TAX_ID_WEIGHTS = [6, 5, 7, 2, 3, 4, 5, 6, 7];

const hasValidCheckDigit = (taxId) => {
  const sum = TAX_ID_WEIGHTS.reduce((total, weight, index) => total + weight * Number(taxId[index]), 0);
  return sum % 11 === Number(taxId[9]);
};

test('the tax id check used below recognises a well-formed id', () => {
  assert.equal(hasValidCheckDigit('1234563218'), true);
});

test('sample customers cannot be mistaken for real ones', () => {
  for (const customer of sampleRecords(NOW).customers) {
    assert.match(customer.email, /@example\.com$/);
    assert.match(customer.phone, /^000 000 \d{3}$/);
    assert.equal(hasValidCheckDigit(customer.tax_id), false, customer.tax_id);
  }
});

test('enquiries are dated from the day the copy was made, newest first', () => {
  const dates = samplePanel(NOW).enquiries.map((enquiry) => enquiry.receivedAt);
  assert.deepEqual(dates, dates.toSorted((a, b) => b - a));
  assert.ok(dates.every((date) => date < NOW && date > NOW - 30 * 24 * 60 * 60 * 1000));
});
