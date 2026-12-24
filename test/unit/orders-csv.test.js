import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ordersCsv } from '../../public/js/orders-csv.js';
import { samplePanel } from '../../src/domain/sample-data.js';

const NOW = Date.UTC(2026, 11, 24, 9);
const [sample] = samplePanel(NOW).orders;

const rowsOf = (csv) => csv.slice(1).split('\r\n').slice(0, -1).map((row) => row.split(';'));

test('the file starts with the mark of UTF-8 and has a row for every order', () => {
  const csv = ordersCsv(samplePanel(NOW).orders);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  const rows = rowsOf(csv);
  assert.deepEqual(rows.map((row) => row.length), Array(5).fill(13));
  assert.deepEqual(rows.map(([number]) => number), ['Numer', '41', '42', '43', '44']);
  assert.deepEqual(rows[1], [
    '41', 'Plandeka na pryzmę', 'Gospodarstwo Siedem Stogów', 'Halina', 'Zmyślin Dolny 12, 00-000 Zmyślin', 'tak', 'Zamontowane',
    '18 gru 2026', '1', '96,00', '4440,00', '1021,20', '5461,20',
  ]);
  assert.deepEqual([rows[2][5], rows[2][6], rows[2][9]], ['nie', 'Gotowe', '20,80']);
});

test('what customers wrote stays one harmless cell', () => {
  const cellFor = (subject) => ordersCsv([{ ...sample, enquiry: { subject } }]).split('\r\n').slice(1, -1).join('\r\n').split(`${sample.number};`)[1];
  assert.ok(cellFor('Plandeka; druga').startsWith('"Plandeka; druga";'));
  assert.ok(cellFor('Na "już"').startsWith('"Na ""już""";'));
  assert.ok(cellFor('dwie\nlinie').startsWith('"dwie\nlinie";'));
  for (const formula of ['=1+1', '+48 000', '-5', '@SUM(A1)', '\t=1']) assert.ok(cellFor(formula).startsWith(`'${formula};`), formula);
  assert.ok(cellFor('=HYPERLINK("a";"b")').startsWith('"\'=HYPERLINK(""a"";""b"")";'));
});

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
