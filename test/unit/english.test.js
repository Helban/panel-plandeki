// The modules of the page in English: they take the language from the page they are on, so it is set before they load.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { priceLine, priceTotal } from '../../src/domain/price.js';
import { linesFromReading, statedIn } from '../../src/domain/reading.js';
import { lineIssues } from '../../src/domain/line-issues.js';
import { samplePanel } from '../../src/domain/sample-data.js';
import { editionIn } from '../../src/editions/index.js';

globalThis.document = { documentElement: { lang: 'en' } };
const { addressOf, inPanel, placeAt, startAddress, todayListAt } = await import('../../public/js/address.js');
const { answersTo } = await import('../../public/js/answers.js');
const { formatCalendarDay, formatDay, formatMetres, formatMoney, parseMetres, parseWholeNumber } = await import('../../public/js/format.js');
const { ordersCsv } = await import('../../public/js/orders-csv.js');

const ENGLISH = editionIn('en');
const NOW = Date.UTC(2026, 11, 24, 9);
const [tarpaulin] = ENGLISH.catalogue;
const fitting = ENGLISH.catalogue.find(({ code }) => code === ENGLISH.codes.installation);

test('money, days and sizes are written the British way', (context) => {
  assert.deepEqual([formatMoney(206100), formatMoney(5)], ['£2,061.00', '£0.05']);
  assert.equal(formatDay(Date.parse('2027-07-01T23:30Z')), '2 July 2027');
  assert.deepEqual([formatMetres(3500), formatMetres(1_000_000), formatMetres(3658)], ['3.5', '1000', '3.658']);
  context.mock.timers.enable({ apis: ['Date'], now: NOW });
  assert.deepEqual([formatCalendarDay('2026-12-28'), formatCalendarDay('2027-12-28')], ['Mon 28 December', 'Tue, 28 December 2027']);
});

test('a comma groups thousands in English, so it is never taken for a decimal point', () => {
  assert.deepEqual(['3.5', ' 12 ', '3,5', '1,500', '3.5555'].map(parseMetres), [3500, 12_000, null, null, null]);
  assert.deepEqual(['12', '1,000'].map(parseWholeNumber), [12, null]);
});

test('every size shown in a field can be read back from it', () => {
  for (const side of [1, 200, 2438, 30_000, 999_999, 1_000_000]) assert.equal(parseMetres(formatMetres(side)), side);
});

test('the first enquiry costs 2,061.00 net, 412.20 VAT, 2,473.20 gross, and sixteen covers need the owner', () => {
  const netOf = (quantity, widthMm, heightMm) => priceLine({ quantity, widthMm, heightMm, installation: true }, { item: tarpaulin, installation: fitting }).net;
  assert.deepEqual(priceTotal([netOf(8, 5000, 2000), netOf(1, 4000, 3000)], ENGLISH), { net: 206_100, vat: 41_220, gross: 247_320 });
  assert.ok(206_100 <= ENGLISH.approvalLimitNet);
  assert.ok(netOf(16, 5000, 2000) + netOf(1, 4000, 3000) > ENGLISH.approvalLimitNet);
});

const readItem = {
  name: 'cover', catalogueCode: 'TARP-650', quantity: 1, quantityUnit: 'pcs', width: 12, widthUnit: 'ft', widthInches: null, height: 6, heightUnit: 'ft', heightInches: 6,
  color: 'black', eyeletSpacing: 12, eyeletUnit: 'in', conflict: '', installation: false, sourceText: 'one cover',
};
const rowOf = (change) => linesFromReading('x', { items: [{ ...readItem, ...change }] }, ENGLISH)[0];

test('feet and inches become millimetres, rounded once', () => {
  const row = rowOf({});
  assert.deepEqual([row.width_mm, row.height_mm, row.eyelet_spacing_mm], [3658, 1981, 305]);
  assert.equal(rowOf({ width: 30, widthUnit: 'in' }).width_mm, 762);
  assert.equal(rowOf({ width: 5, widthUnit: 'OTHER' }).width_mm, null);
  assert.deepEqual([rowOf({ width: 2, widthUnit: 'm', widthInches: 6 }).width_mm, rowOf({ width: 30, widthUnit: 'in', widthInches: 6 }).width_mm], [null, null]);
  assert.equal(statedIn({ ...readItem, width: 4000, widthInches: 6 }, ENGLISH).widthMm.text, '4000 ft 6 in');
  assert.equal(statedIn({ ...readItem, width: 4.5, widthUnit: 'NONE' }, ENGLISH).widthMm.text, '4.5');
});

test('differences between a message and a document are read in every unit the customers use', () => {
  const issueOf = (field, inMessage, inDocument) => {
    const item = { ...readItem, seenIn: 'BOTH', differences: [{ field, inMessage, inDocument }] };
    const [row] = linesFromReading('x', { items: [item] }, ENGLISH);
    const line = { quantity: row.quantity, widthMm: row.width_mm, heightMm: row.height_mm, color: row.color, eyeletSpacingMm: row.eyelet_spacing_mm, installation: row.installation, sourceText: '' };
    const difference = lineIssues(line, tarpaulin, { enquiryBody: '', readItem: item, edition: ENGLISH }).find(({ kind }) => kind === 'difference');
    return difference && [difference.message.value, difference.document.value];
  };
  assert.deepEqual(issueOf('quantity', '3 pcs', '1,200 pieces'), [3, 1200]);
  assert.deepEqual(issueOf('quantity', '4 off', '6'), [4, 6]);
  assert.deepEqual(issueOf('width', '8 ft 6 in', '2.5 m'), [2591, 2500]);
  assert.deepEqual(issueOf('width', '8\'6"', '9′'), [2591, 2743]);
  assert.deepEqual(issueOf('eyeletSpacing', '18"', '50 centimetres'), [457, 500]);
  assert.deepEqual(issueOf('installation', 'yes', 'No'), [true, false]);
  assert.deepEqual(issueOf('quantity', 'about 15', '14 pcs'), [null, 14]);
  assert.equal(issueOf('width', '10 ft', '120 inches'), undefined);
});

test('a size without a unit is offered in feet and inches too, and says what it was meant as', () => {
  const labels = answersTo({ blocking: true, kind: 'withoutUnit', field: 'widthMm', stated: '12' }).map(({ label }) => label);
  assert.deepEqual(labels, ['12 m', '3.658 m (12 ft)', '0.305 m (12 in)']);
});

test('the addresses of the screens are in English and lead back to them', () => {
  assert.deepEqual([addressOf.enquiry('winter-covers'), addressOf.todayList('late'), inPanel(addressOf.order(41))], ['#enquiry/winter-covers', '#today/late', '/en/#order/41']);
  const { enquiries } = samplePanel(NOW, ENGLISH);
  assert.equal(startAddress('?start=enquiry', enquiries), '#enquiry/winter-covers');
  assert.equal(startAddress('?start=orders', enquiries), '#orders');
  assert.equal(startAddress('?start=zlecenia', enquiries), null);
  assert.deepEqual(['#order/45', '#orders', '#enquiries/', '#quote/45', '#today/late', '#new-enquiry/winter-covers', '#zlecenia'].map((hash) => placeAt(hash).screen), ['order', 'orderList', 'enquiryList', 'quote', 'today', 'compose', 'enquiry']);
  assert.equal(todayListAt('late'), 'late');
});

test('every month in the file for Excel has the three letters Excel knows', () => {
  const [sample] = samplePanel(NOW, ENGLISH).orders;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const written = months.map((_, index) => ordersCsv([{ ...sample, day: `2027-${String(index + 1).padStart(2, '0')}-28` }]).match(/28 \S+ 2027/)[0]);
  assert.deepEqual(written, months.map((month) => `28 ${month} 2027`));
});

test('the file for Excel has commas between the cells and quotes around a cell that holds one', () => {
  const csv = ordersCsv(samplePanel(NOW, ENGLISH).orders);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  const [header, first] = csv.slice(1).split('\r\n');
  assert.equal(header.split(',').length, 13);
  assert.equal(first, '41,Compost bay sheet,Sleepy Hedgehog Garden Centre,Owen,"12 Imaginary Lane, Madeupton, ZZ0 4ZZ",yes,Fitted,18 Dec 2026,1,42,801.00,160.20,961.20');
});
