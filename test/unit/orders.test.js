import assert from 'node:assert/strict';
import { test } from 'node:test';
import { placeAt } from '../../public/js/address.js';
import { formatCalendarDay } from '../../public/js/format.js';
import { STAGES as SHOWN_STAGES } from '../../public/js/order-facts.js';
import { byDay } from '../../public/js/order-list-page.js';
import en from '../../public/js/texts/en.js';
import pl from '../../public/js/texts/pl.js';
import { eventRecord, historyView } from '../../src/domain/history.js';
import { isLate, parseDay, parseStage, STAGES } from '../../src/domain/orders.js';
import { ROLES } from '../../src/domain/roles.js';
import { easterOf } from '../../src/domain/calendar.js';
import { workingDay } from '../../src/domain/sample-days.js';
import { samplePanel } from '../../src/domain/sample-data.js';
import { editionIn, LANGUAGES } from '../../src/editions/index.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const [POLISH, ENGLISH] = [editionIn('pl'), editionIn('en')];
const NOW = Date.UTC(2026, 11, 24, 9);

test('a day is a real one, near enough, or empty', () => {
  for (const day of ['2027-01-14', '2028-02-29', '']) assert.equal(parseDay(day, NOW), day);
  const refused = ['2027-02-29', '2027-02-31', '2027-13-01', '0206-01-14', '2036-01-14', '14.01.2027', '2027-1-4', '2027-01-14T10:00', null, 20270114, undefined];
  for (const day of refused) assert.equal(parseDay(day, NOW), null, String(day));
});

test('only our stages are stages', () => {
  for (const stage of STAGES) assert.equal(parseStage(stage), stage);
  for (const stage of ['', 'Gotowe', 'toString', null, 0]) assert.equal(parseStage(stage), null, String(stage));
});

test('the page and the Worker have the same stages in the same order', () => {
  assert.deepEqual(SHOWN_STAGES, STAGES);
  for (const texts of [pl, en]) assert.deepEqual([Object.keys(texts.stages), Object.keys(texts.stageGroups)], [STAGES, STAGES]);
});

test('the first correction of a field replaces the reading, a later one replaces a person', () => {
  const corrected = (id, linePosition, field, from, to) =>
    ({ id, ...eventRecord({ enquiryId: 'wiata', at: id, actor: 'office', kind: 'lineCorrected', linePosition, field, from, to }) });
  const history = historyView({ received_at: 0 }, [
    corrected(3, 1, 'quantity', 12, 14),
    corrected(1, 1, 'quantity', 6, 12),
    corrected(2, 2, 'quantity', 1, 2),
    corrected(4, 1, 'widthMm', 4000, 5000),
  ]);
  assert.equal(history[0].kind, 'enquiryReceived');
  assert.deepEqual(
    history.slice(1).map(({ linePosition, from, to, replacesReading }) => [linePosition, from, to, replacesReading]),
    [[1, 6, 12, true], [2, 1, 2, true], [1, 12, 14, false], [1, 4000, 5000, true]],
  );
});

const FREE_DAYS = {
  pl: ['01-01', '01-06', '05-01', '05-03', '08-15', '11-01', '11-11', '12-24', '12-25', '12-26'],
  en: ['01-01', '12-25', '12-26'],
};

const isWorkingMoment = (at, language) => {
  const date = new Date(at);
  const isOfficeHour = date.getUTCHours() >= 8 && date.getUTCHours() < 14;
  return isOfficeHour && ![0, 6].includes(date.getUTCDay()) && !FREE_DAYS[language].includes(date.toISOString().slice(5, 10));
};

for (const language of LANGUAGES) test(`sample orders tell a story that could have happened, whatever day and hour the copy is made: ${language}`, () => {
  const edition = editionIn(language);
  const TWO_YEARS_OF_HALF_DAYS = 2 * 2 * 365;
  for (let shift = 0; shift < TWO_YEARS_OF_HALF_DAYS; shift++) {
    const now = NOW + shift * (DAY_MS / 2) - 9 * 60 * 60 * 1000;
    const { orders } = samplePanel(now, edition);
    const [office, owner, crew] = ROLES.map((role) => samplePanel(now, edition, role).bell);
    assert.deepEqual([office.unread, owner.unread, crew.unread, owner.items[0].kind], [0, 1, 0, 'quoteWaiting'], new Date(now).toISOString());
    const started = new Date(now).toISOString();
    assert.deepEqual(orders.map(({ stage }) => stage).toSorted(), STAGES.toSorted());
    assert.equal(orders.filter((order) => order.isLate).length, 1, started);
    for (const { stage, day, history, number } of orders) {
      const times = history.map(({ at }) => at);
      assert.ok(times.every((at, index) => index === 0 || at > times[index - 1]), `${number} from ${started}`);
      assert.ok(times.at(-1) < now, `${number} from ${started}`);
      for (const at of [...times, Date.parse(`${day}T12:00Z`)]) assert.ok(isWorkingMoment(at, language), `${number} from ${started}`);
      assert.equal(history.findLast(({ kind }) => kind === 'stageMoved')?.to ?? 'toSew', stage);
    }
  }
});

test('Easter Monday and Corpus Christi are free days too', () => {
  const easterDays = [2026, 2027, 2028, 2029, 2030].map((year) => new Date(easterOf(year)).toISOString().slice(0, 10));
  assert.deepEqual(easterDays, ['2026-04-05', '2027-03-28', '2028-04-16', '2029-04-01', '2030-04-21']);
  assert.equal(workingDay(Date.UTC(2027, 2, 29), 0, POLISH), '2027-03-30');
  assert.equal(workingDay(Date.UTC(2027, 4, 27), 0, POLISH), '2027-05-28');
});

test('a day is late from the next morning on, until the order is done', () => {
  const late = (day, stage = 'ready') => isLate({ day, stage }, NOW, POLISH);
  assert.deepEqual([late('2026-12-23'), late('2026-12-24'), late('2026-12-25'), late('')], [true, false, false, false]);
  assert.equal(late('2026-12-23', 'done'), false);
});

test('bank holidays are free days in the English workshop, the moved ones too', () => {
  const off = ['2026-12-28', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30', '2027-12-27', '2027-12-28', '2028-01-03', '2023-01-02'];
  for (const day of off) assert.notEqual(workingDay(Date.parse(day), 0, ENGLISH), day);
  // Ordinary working days that a rule a little too wide would take away.
  for (const day of ['2026-12-24', '2026-12-29', '2027-05-10', '2027-05-24', '2027-08-23', '2027-01-04', '2028-12-28', '2029-01-02']) {
    assert.equal(workingDay(Date.parse(day), 0, ENGLISH), day);
  }
});

test('the day changes at midnight in the workshop, wherever the visitor is', () => {
  assert.deepEqual(
    ['2026-12-24T22:59Z', '2026-12-24T23:01Z', '2027-07-01T21:59Z', '2027-07-01T22:01Z'].map((moment) => POLISH.dayOf(Date.parse(moment))),
    ['2026-12-24', '2026-12-25', '2027-07-01', '2027-07-02'],
  );
  assert.deepEqual(
    ['2026-12-24T23:59Z', '2026-12-25T00:01Z', '2027-07-01T22:59Z', '2027-07-01T23:01Z'].map((moment) => ENGLISH.dayOf(Date.parse(moment))),
    ['2026-12-24', '2026-12-25', '2027-07-01', '2027-07-02'],
  );
});

test('the nearest day stands first and an order without one last', () => {
  const days = [['2027-02-01', 1], ['', 2], ['2026-12-28', 3], ['2026-12-28', 4]].map(([day, number]) => ({ day, number }));
  assert.deepEqual(days.toReversed().toSorted(byDay).map(({ number }) => number), [3, 4, 1, 2]);
});

test('an address that leads nowhere still opens the right section', () => {
  const screens = ['#zlecenie/45', '#zlecenie/abc', '#zlecenia', '#zlecenia/', '#oferta/45', '#zapytania', '#nonsense', ''].map((hash) => placeAt(hash).screen);
  assert.deepEqual(screens, ['order', 'order', 'orderList', 'orderList', 'quote', 'enquiryList', 'enquiry', 'enquiry']);
});

test('a day of another year says so', (context) => {
  context.mock.timers.enable({ apis: ['Date'], now: NOW });
  assert.equal(formatCalendarDay('2026-12-28'), 'pon., 28 grudnia');
  assert.equal(formatCalendarDay('2027-12-28'), 'wt., 28 grudnia 2027');
});

test('a sample day for today does not get stuck on a weekend', () => {
  assert.equal(workingDay(Date.UTC(2026, 11, 26, 9), 0, POLISH), '2026-12-28');
});
