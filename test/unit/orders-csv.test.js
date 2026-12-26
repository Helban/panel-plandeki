import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ordersCsv } from '../../public/js/orders-csv.js';
import { samplePanel } from '../../src/domain/sample-data.js';
import { editionIn } from '../../src/editions/index.js';

const NOW = Date.UTC(2026, 11, 24, 9);
const { orders } = samplePanel(NOW, editionIn('pl'));
const [sample] = orders;

const rowsOf = (csv) => csv.slice(1).split('\r\n').slice(0, -1).map((row) => row.split(';'));

test('the file starts with the mark of UTF-8 and has a row for every order', () => {
  const csv = ordersCsv(orders);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  const rows = rowsOf(csv);
  assert.deepEqual(rows.map((row) => row.length), Array(5).fill(13));
  assert.deepEqual(rows.map(([number]) => number), ['Numer', '41', '42', '43', '44']);
  assert.deepEqual(rows[1], [
    '41', 'Plandeka na pryzmę', 'Gospodarstwo Siedem Stogów', 'Halina', 'Zmyślin Dolny 12, 00-000 Zmyślin', 'tak', 'Zamontowane',
    '18 gru 2026', '1', '96', '4440,00', '1021,20', '5461,20',
  ]);
  assert.deepEqual([rows[2][5], rows[2][6], rows[2][9]], ['nie', 'Gotowe', '20,8']);
});

const WRITTEN_BY_CUSTOMERS = {
  subject: (text) => ({ enquiry: { subject: text } }),
  name: (text) => ({ customer: { name: text, person: '' } }),
  person: (text) => ({ customer: { name: 'Firma', person: text } }),
  address: (text) => ({ address: text }),
};
const LIKE_FORMULAS_AND_NUMBERS = ['=1+1', '+48 000', '-5', '@SUM(A1)', '\t=1', '0012', '1/2', '12.01.2027', '1E5', '12-13'];
const CELLS = new Map([
  ['Plandeka; druga', '"Plandeka; druga"'],
  ['Na "już"', '"Na ""już"""'],
  ['dwie\nlinie', '"dwie\nlinie"'],
  ['=HYPERLINK("a";"b")', '"\'=HYPERLINK(""a"";""b"")"'],
  ['4 plandeki', '4 plandeki'],
  ...LIKE_FORMULAS_AND_NUMBERS.map((text) => [text, `'${text}`]),
]);

for (const [field, change] of Object.entries(WRITTEN_BY_CUSTOMERS)) {
  test(`what customers wrote as the ${field} stays one harmless cell`, () => {
    for (const [text, cell] of CELLS) assert.ok(ordersCsv([{ ...sample, ...change(text) }]).includes(`;${cell};`), text);
  });
}

test('a day is written the way a Polish Excel reads it, in every month', () => {
  const months = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
  const written = months.map((_, index) => rowsOf(ordersCsv([{ ...sample, day: `2027-${String(index + 1).padStart(2, '0')}-28` }]))[1][7]);
  assert.deepEqual(written, months.map((month) => `28 ${month} 2027`));
});

test('an order nobody has named, planned or measured still has all its columns', () => {
  const bare = { ...sample, day: '', address: '', customer: { name: '', person: '' } };
  const [, row] = rowsOf(ordersCsv([bare]));
  assert.deepEqual([row.length, row[2], row[3], row[4], row[7]], [13, 'Klient bez nazwy', '', '', '']);
});
