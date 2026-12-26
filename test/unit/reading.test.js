import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCorrection } from '../../src/domain/corrections.js';
import { lineIssues } from '../../src/domain/line-issues.js';
import { linesFromReading } from '../../src/domain/reading.js';
import { enquiryViews } from '../../src/domain/panel-view.js';
import { sampleRecords, storedReadingOf } from '../../src/domain/sample-data.js';
import { editionIn, LANGUAGES } from '../../src/editions/index.js';
import { requestDigest, sampleDocument } from '../../scripts/request-digest.js';
import { toMillimetres } from '../../src/domain/units.js';

const POLISH = editionIn('pl');
const NOW = Date.UTC(2026, 11, 23, 12);
const TARPAULIN = { unit: 'm2', priceNet: 4500 };
const BODY = 'Prosimy o 6 sztuk 4 x 3 m, szare.';
const complete = {
  quantity: 6, widthMm: 4000, heightMm: 3000, installation: false, sourceText: '6 sztuk 4 x 3 m',
};
const readItem = {
  name: 'Plandeka', catalogueCode: 'PL-650', quantity: 6, quantityUnit: 'szt.', width: 4, widthUnit: 'm', height: 3, heightUnit: 'm',
  color: 'szary', eyeletSpacing: null, eyeletUnit: 'BRAK', installation: false, conflict: '', sourceText: '6 sztuk 4 x 3 m',
};
const nothingRead = { ...readItem, quantity: null, width: null, height: null, installation: null };
const issuesOf = (change, item = TARPAULIN, read = nothingRead) =>
  lineIssues({ ...complete, ...change }, item, { enquiryBody: BODY, readItem: read, edition: POLISH }).map(({ kind, field, blocking }) => `${kind} ${field}${blocking ? ' !' : ''}`);

test('sizes become whole millimetres, and a size without a unit is unknown', () => {
  assert.equal(toMillimetres({ value: 3.5, unit: 'm' }, POLISH), 3500);
  assert.equal(toMillimetres({ value: 50, unit: 'cm' }, POLISH), 500);
  assert.equal(toMillimetres({ value: 1.005, unit: 'm' }, POLISH), 1005);
  assert.equal(toMillimetres({ value: 4, unit: 'BRAK' }, POLISH), null);
  assert.equal(toMillimetres({ value: null, unit: 'm' }, POLISH), null);
});

test('a Polish reading knows no feet or inches: a person decides what they come to', () => {
  for (const unit of ['ft', 'in']) assert.equal(toMillimetres({ value: 10, unit }, POLISH), null, unit);
  const item = { ...readItem, seenIn: 'OBA', differences: [{ field: 'width', inMessage: '10 ft', inDocument: '3,048 m' }] };
  assert.equal(linesFromReading('wiata', { items: [item] }, POLISH)[0].width_mm, null);
});

test('a complete line has nothing to look at', () => {
  assert.deepEqual(issuesOf({}), []);
});

test('whatever the price needs and the client left out blocks the price', () => {
  assert.deepEqual(issuesOf({ heightMm: null }), ['missing heightMm !']);
  assert.deepEqual(issuesOf({ quantity: null, installation: null }), ['missing quantity !', 'missing installation !']);
  assert.deepEqual(issuesOf({}, null), ['notInCatalogue catalogueCode !']);
  assert.deepEqual(issuesOf({ widthMm: null, installation: null }, null), ['notInCatalogue catalogueCode !']);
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

test('an empty field says why it is empty', () => {
  const issuesFor = (item) => {
    const [row] = linesFromReading('wiata', { items: [item] }, POLISH);
    const line = { ...complete, quantity: row.quantity, widthMm: row.width_mm, heightMm: row.height_mm };
    return lineIssues(line, TARPAULIN, { enquiryBody: BODY, readItem: item, edition: POLISH }).map(({ kind, field, stated }) => [kind, field, stated]);
  };
  assert.deepEqual(issuesFor({ ...readItem, width: 4.5, widthUnit: 'BRAK' }), [['withoutUnit', 'widthMm', '4,5']]);
  assert.deepEqual(issuesFor({ ...readItem, height: 5000 }), [['unusable', 'heightMm', '5000 m']]);
  assert.deepEqual(issuesFor({ ...readItem, quantity: 36, quantityUnit: 'm²' }), [['unusable', 'quantity', '36 m²']]);
  assert.deepEqual(issuesFor({ ...readItem, quantity: 2.5 }), [['unusable', 'quantity', '2,5']]);
  assert.deepEqual(
    issuesFor({ ...readItem, quantity: null, conflict: 'Raz 8, raz 6 sztuk.' }),
    [['toFillIn', 'quantity', undefined], ['conflict', 'conflict', 'Raz 8, raz 6 sztuk.']],
  );
  assert.deepEqual(issuesFor({ ...readItem, width: 40, widthUnit: 'INNA' }), [['unusable', 'widthMm', '40']]);
  assert.deepEqual(issuesFor({ ...readItem, width: 4.5, widthUnit: 'brak' }), [['withoutUnit', 'widthMm', '4,5']]);
  assert.deepEqual(issuesOf({ widthMm: null }, TARPAULIN, null), ['toFillIn widthMm !']);
});

test('a conflict is settled by a correction, but only when nothing is left to fill in', () => {
  const read = { ...readItem, quantity: null, conflict: 'Raz 8, raz 6 sztuk.' };
  const kindsFor = (change, isCorrected) =>
    lineIssues({ ...complete, ...change }, TARPAULIN, { enquiryBody: BODY, readItem: read, isCorrected, edition: POLISH }).map(({ kind }) => kind);
  assert.deepEqual(kindsFor({ quantity: null }, true), ['toFillIn', 'conflict']);
  assert.deepEqual(kindsFor({}, false), ['conflict']);
  assert.deepEqual(kindsFor({}, true), []);
});

test('of things we do not sell any amount is kept and none looks odd', () => {
  for (const quantity of [500, 25_000, 2.5]) {
    const item = { ...readItem, name: 'Ulotka', catalogueCode: 'BRAK', quantity, sourceText: '6 sztuk 4 x 3 m' };
    const [row] = linesFromReading('wiata', { items: [item] }, POLISH);
    assert.equal(row.quantity, quantity);
    const kinds = lineIssues({ ...complete, quantity }, undefined, { enquiryBody: BODY, readItem: item, edition: POLISH }).map(({ kind }) => kind);
    assert.deepEqual(kinds, ['notInCatalogue']);
  }
});

test('no eyelets at all is an answer, not a missing one', () => {
  const spacingOf = (change) => linesFromReading('wiata', { items: [{ ...readItem, ...change }] }, POLISH)[0].eyelet_spacing_mm;
  assert.equal(spacingOf({ eyeletSpacing: 0, eyeletUnit: 'BRAK' }), 0);
  assert.equal(spacingOf({ eyeletSpacing: null }), null);
  assert.equal(spacingOf({ eyeletSpacing: 50, eyeletUnit: 'CM' }), 500);
  assert.equal(spacingOf({ eyeletSpacing: -5, eyeletUnit: 'cm' }), null);
});

test('a code from outside the catalogue is no match, and only its unit may be something else than pieces', () => {
  const rowOf = (change) => linesFromReading('wiata', { items: [{ ...readItem, ...change }] }, POLISH)[0];
  assert.equal(rowOf({ catalogueCode: 'PL-999' }).catalogue_code, null);
  assert.equal(rowOf({ catalogueCode: 'pl-650' }).catalogue_code, 'PL-650');
  const wire = rowOf({ catalogueCode: 'BRAK', quantity: 25, quantityUnit: 'kg' });
  assert.deepEqual([wire.quantity, wire.quantity_unit], [25, 'kg']);
  assert.equal(rowOf({ quantityUnit: 'Sztuk' }).quantity_unit, '');
});

test('the stored readings answer the messages, instructions and model used today', () => {
  for (const edition of LANGUAGES.map(editionIn)) {
    const { enquiries } = sampleRecords(NOW, edition);
    assert.equal(enquiries.length, 10);
    for (const { id, body } of enquiries) {
      const request = requestDigest({ message: body, document: sampleDocument(id, edition), edition });
      assert.equal(edition.samples.readings[id].request, request, `${id}: run scripts/read-samples.js`);
    }
  }
});

test('sample readings quote their messages and leave open only what the customers left out', () => {
  const openIn = (edition) => {
    const { enquiries, customers, catalogue_items: catalogue, ...rest } = sampleRecords(NOW, edition);
    const read = storedReadingOf(edition.samples.unread.id, NOW, edition);
    const views = enquiryViews({
      ...rest,
      enquiries,
      customers,
      catalogue_items: catalogue,
      readings: [...rest.readings, ...read.readings],
      enquiry_lines: [...rest.enquiry_lines, ...read.enquiry_lines],
    }, edition);
    return views.flatMap(({ id, lines }) => lines.flatMap(({ issues }) => issues.map(({ kind, field }) => `${id} ${kind} ${field}`))).toSorted();
  };
  assert.deepEqual(openIn(POLISH), ['slomiane-bele missing installation', 'wiata missing heightMm']);
  assert.deepEqual(openIn(editionIn('en')), ['timber-sheets missing installation', 'winter-covers missing heightMm']);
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
