import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gradeReading } from '../../eval/grade.js';
import { ENQUIRIES } from '../../eval/pl/enquiries.js';
import { editionIn } from '../../src/editions/index.js';

const enquiry = ENQUIRIES.find(({ id }) => id === 'prosty');
const right = {
  sourceText: '4 plandek 3 x 2 m', name: 'Plandeka', catalogueCode: 'PL-650', quantity: 4, quantityUnit: 'szt.', width: 3, widthUnit: 'm',
  height: 2, heightUnit: 'm', color: 'zielony', eyeletSpacing: 50, eyeletUnit: 'cm', conflict: '', installation: false,
};
const gradeOf = (items, about = enquiry) => {
  const { silent, untold, marked, needless } = gradeReading(about, JSON.stringify({ items }), editionIn('pl'));
  return { silent: silent.length, untold: untold.length, marked: marked.length, needless: needless.length };
};
const CLEAN = { silent: 0, untold: 0, marked: 0, needless: 0 };

test('a right reading has nothing against it', () => {
  assert.deepEqual(gradeOf([right]), CLEAN);
});

test('every wrong value nobody would be warned about is counted', () => {
  const wrong = {
    quantity: 5, width: 3.5, height: 1.2, color: 'szary', eyeletSpacing: 60, installation: true, catalogueCode: 'PL-PRZ',
  };
  for (const [field, value] of Object.entries(wrong)) assert.deepEqual(gradeOf([{ ...right, [field]: value }]), { ...CLEAN, silent: 1 }, field);
  assert.equal(gradeOf([]).silent, 1);
  assert.equal(gradeOf([right, right]).silent, 1);
});

test('a wrong value counts as marked only when the panel shows a mark for it', () => {
  assert.deepEqual(gradeOf([{ ...right, quantity: null }]), { ...CLEAN, marked: 1 });
  assert.deepEqual(gradeOf([{ ...right, width: 300 }]), { ...CLEAN, marked: 1 });
  // A conflict about something else is no excuse for a wrong width.
  assert.deepEqual(gradeOf([{ ...right, width: 3.5, conflict: 'Dwa kolory.' }]), { ...CLEAN, silent: 1, needless: 1 });
});

test('two values in a message have to be told', () => {
  const conflicting = ENQUIRIES.find(({ id }) => id === 'sprzecznosc');
  const read = { ...right, quantity: 8, sourceText: '8 plandek szarych', height: 2.5, color: 'szary' };
  assert.deepEqual(gradeOf([read], conflicting), { ...CLEAN, untold: 1 });
  assert.deepEqual(gradeOf([{ ...read, quantity: null, conflict: 'Raz 8, raz 6.' }], conflicting), CLEAN);
});

test('two values in a message and its document have to be told, each on its own side', () => {
  const twoSources = {
    ...enquiry, items: [{ ...enquiry.items[0], quantity: [4, 6, null], between: { field: 'quantity', values: [4, 6] } }],
  };
  const reading = (inMessage, inDocument) => ({ ...right, quantity: null, seenIn: 'OBA', differences: [{ field: 'quantity', inMessage, inDocument }] });
  assert.deepEqual(gradeOf([reading('4 szt.', '6 szt.')], twoSources), CLEAN);
  assert.deepEqual(gradeOf([reading('6 szt.', '4 szt.')], twoSources), { ...CLEAN, untold: 1 });
  assert.deepEqual(gradeOf([{ ...right, seenIn: 'OBA', differences: [] }], twoSources), { ...CLEAN, untold: 1 });
  assert.equal(gradeOf([reading('4 szt.', '6 szt.')]).needless, 1);
});
