import assert from 'node:assert/strict';
import { test } from 'node:test';
import { samplePanel, sampleRecords } from '../../src/domain/sample-data.js';
import { editionIn, LANGUAGES } from '../../src/editions/index.js';

const NOW = Date.UTC(2026, 11, 23, 12);
const TAX_ID_WEIGHTS = [6, 5, 7, 2, 3, 4, 5, 6, 7];

const hasValidCheckDigit = (taxId) => {
  const sum = TAX_ID_WEIGHTS.reduce((total, weight, index) => total + weight * Number(taxId[index]), 0);
  return sum % 11 === Number(taxId[9]);
};

/** British VAT numbers are checked modulo 97, the newer ones after adding 55. */
const isValidVatNumber = (number) => {
  const sum = [8, 7, 6, 5, 4, 3, 2].reduce((total, weight, index) => total + weight * Number(number[index]), 0) + Number(number.slice(7));
  return [0, 55].some((added) => (sum + added) % 97 === 0);
};

const MADE_UP = {
  pl: { phone: /^000 000 \d{3}$/, isValidTaxId: hasValidCheckDigit },
  // Ofcom keeps these numbers for films and never gives them to anybody.
  en: { phone: /^01632 960\d{3}$/, isValidTaxId: isValidVatNumber },
};

test('the tax id checks used below recognise a well-formed id', () => {
  assert.equal(hasValidCheckDigit('1234563218'), true);
  assert.deepEqual([isValidVatNumber('123456782'), isValidVatNumber('123456727')], [true, true]);
});

test('sample customers cannot be mistaken for real ones', () => {
  for (const language of LANGUAGES) {
    const { phone, isValidTaxId } = MADE_UP[language];
    for (const customer of sampleRecords(NOW, editionIn(language)).customers) {
      assert.match(customer.email, /@example\.com$/);
      assert.match(customer.phone, phone);
      assert.equal(isValidTaxId(customer.tax_id), false, customer.tax_id);
    }
  }
});

test('enquiries are dated from the day the copy was made, newest first', () => {
  const dates = samplePanel(NOW, editionIn('pl')).enquiries.map((enquiry) => enquiry.receivedAt);
  assert.deepEqual(dates, dates.toSorted((a, b) => b - a));
  assert.ok(dates.every((date) => date < NOW && date > NOW - 30 * 24 * 60 * 60 * 1000));
});
