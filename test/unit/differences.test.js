import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lineIssues } from '../../src/domain/line-issues.js';
import { linesFromReading } from '../../src/domain/reading.js';
import { editionIn } from '../../src/editions/index.js';

const POLISH = editionIn('pl');
const readItem = {
  sourceText: '1 Osłona boku 6', name: 'Osłona', catalogueCode: 'PL-650', quantity: 6, quantityUnit: 'szt.', width: 3, widthUnit: 'm', height: 2,
  heightUnit: 'm', color: 'zielony', eyeletSpacing: 50, eyeletUnit: 'cm', conflict: '', installation: true, seenIn: 'OBA', differences: [],
};
const itemWith = (...differences) => ({ ...readItem, differences: differences.map(([field, inMessage, inDocument]) => ({ field, inMessage, inDocument })) });
const rowOf = (item) => linesFromReading('x', { items: [item] }, POLISH)[0];
const lineOf = (row) => ({
  quantity: row.quantity, widthMm: row.width_mm, heightMm: row.height_mm, color: row.color, eyeletSpacingMm: row.eyelet_spacing_mm,
  installation: row.installation === null ? null : row.installation === 1, sourceText: row.source_text,
});
const [tarpaulin] = POLISH.catalogue;
const issuesOf = (item, change = {}) => lineIssues({ ...lineOf(rowOf(item)), ...change }, tarpaulin, { enquiryBody: 'Dzień dobry', readItem: item, edition: POLISH });

test('a value the two sources disagree about is taken away from the model and given to a person', () => {
  const item = itemWith(['quantity', '4 szt.', '6 szt.']);
  assert.equal(rowOf(item).quantity, null);
  assert.deepEqual(issuesOf(item), [{
    kind: 'difference', field: 'quantity', blocking: true, isOpen: true, message: { text: '4 szt.', value: 4 }, document: { text: '6 szt.', value: 6 },
  }]);
});

test('both values stay beside the field after the choice, and no longer hold the price back', () => {
  const [issue] = issuesOf(itemWith(['quantity', '4', '6']), { quantity: 4 });
  assert.deepEqual([issue.blocking, issue.isOpen, issue.message.value, issue.document.value], [false, false, 4, 6]);
});

test('every field that can differ is emptied and has two values to choose from', () => {
  const cases = {
    width: [['4,5 m', '400 cm'], 'width_mm', [4500, 4000]],
    height: [['2.2 m', '2500 mm'], 'height_mm', [2200, 2500]],
    eyeletSpacing: [['30 cm', '0,5 metra'], 'eyelet_spacing_mm', [300, 500]],
    installation: [['nie', 'Tak'], 'installation', [false, true]],
    color: [['szary', 'zielony'], 'color', ['szary', 'zielony']],
  };
  for (const [field, [[inMessage, inDocument], column, values]] of Object.entries(cases)) {
    const item = itemWith([field, inMessage, inDocument]);
    assert.ok([null, ''].includes(rowOf(item)[column]), field);
    const [{ message, document }] = issuesOf(item);
    assert.deepEqual([message.value, document.value], values, field);
  }
});

test('the same size in other units is no difference, and is not lost when the model has left it out', () => {
  const same = { ...itemWith(['width', '3 m', '300 cm']), width: null, widthUnit: 'BRAK' };
  assert.equal(rowOf(same).width_mm, 3000);
  assert.deepEqual(issuesOf(same), []);
  const oneSided = { ...itemWith(['quantity', '', '6 szt.']), quantity: null };
  assert.equal(rowOf(oneSided).quantity, 6);
  assert.equal(rowOf({ ...itemWith(['color', '', 'zielony']), color: '' }).color, 'zielony');
  assert.equal(rowOf({ ...itemWith(['installation', 'nie', '']), installation: null }).installation, 0);
});

test('words that are no amount are shown without a value to press', () => {
  for (const words of ['około czterech', '4 lub 5', '12 kg', '0 szt.', '2,5 szt.', '20000 szt.']) {
    const [{ message, document, isOpen }] = issuesOf(itemWith(['quantity', words, '6 szt.']));
    assert.deepEqual([message, document.value, isOpen], [{ text: words, value: null }, 6, true]);
  }
  assert.equal(issuesOf(itemWith(['installation', 'constructor', 'tak']))[0].message.value, null);
  assert.equal(issuesOf(itemWith(['quantity', '1 200 szt.', '6 szt.']))[0].message.value, 1200);
});

test('words of the document are not reported as missing from the message, words of the message are', () => {
  const kindsOf = (item) => issuesOf(item).map(({ kind }) => kind);
  assert.deepEqual(kindsOf(readItem), []);
  assert.deepEqual(kindsOf({ ...readItem, seenIn: 'dokument' }), []);
  assert.deepEqual(kindsOf({ ...readItem, seenIn: 'WIADOMOSC' }), ['sourceNotFound']);
});
