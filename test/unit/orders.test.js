import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatCalendarDay } from '../../public/js/format.js';
import { isLate, STAGES as SHOWN_STAGES } from '../../public/js/order-facts.js';
import { byDay } from '../../public/js/order-list-page.js';
import texts from '../../public/js/texts/pl.js';
import { eventRecord, historyView } from '../../src/domain/history.js';
import { parseDay, parseStage, STAGES } from '../../src/domain/orders.js';
import { workingDay } from '../../src/domain/sample-days.js';
import { samplePanel } from '../../src/domain/sample-data.js';

const DAY_MS = 24 * 60 * 60 * 1000;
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
  assert.deepEqual([Object.keys(texts.stages), Object.keys(texts.stageGroups)], [STAGES, STAGES]);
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

test('sample orders fill every stage and tell a story that could have happened', (context) => {
  context.mock.timers.enable({ apis: ['Date'], now: NOW });
  // A week of starting days at odd hours, so that weekends and nights fall everywhere.
  for (let shift = 0; shift < 14; shift++) {
    const now = NOW + shift * (DAY_MS / 2) - 9 * 60 * 60 * 1000;
    const { orders } = samplePanel(now);
    assert.deepEqual(orders.map(({ stage }) => stage).toSorted(), STAGES.toSorted());
    for (const { stage, day, history, number } of orders) {
      const times = history.map(({ at }) => at);
      assert.deepEqual(times, times.toSorted((a, b) => a - b), String(number));
      assert.ok(times.at(-1) < now, String(number));
      assert.ok(![0, 6].includes(new Date(day).getUTCDay()), day);
      for (const at of times) {
        assert.ok(![0, 6].includes(new Date(at).getUTCDay()), `${number}: ${new Date(at).toISOString()}`);
        assert.ok(new Date(at).getUTCHours() >= 8 && new Date(at).getUTCHours() < 14, new Date(at).toISOString());
      }
      const lastMove = history.findLast(({ kind }) => kind === 'stageMoved');
      assert.equal(lastMove?.to ?? 'toSew', stage);
    }
    context.mock.timers.setTime(now);
    assert.equal(orders.filter(isLate).length, 1);
  }
});

test('a day is late from the next morning on, until the order is done', (context) => {
  context.mock.timers.enable({ apis: ['Date'], now: NOW });
  const late = (day, stage = 'ready') => isLate({ day, stage });
  assert.deepEqual([late('2026-12-23'), late('2026-12-24'), late('2026-12-25'), late('')], [true, false, false, false]);
  assert.equal(late('2026-12-23', 'done'), false);
});

test('the nearest day stands first and an order without one last', () => {
  const days = [['2027-02-01', 1], ['', 2], ['2026-12-28', 3], ['2026-12-28', 4]].map(([day, number]) => ({ day, number }));
  assert.deepEqual(days.toReversed().toSorted(byDay).map(({ number }) => number), [3, 4, 1, 2]);
});

test('a day of another year says so', (context) => {
  context.mock.timers.enable({ apis: ['Date'], now: NOW });
  assert.equal(formatCalendarDay('2026-12-28'), 'pon., 28 grudnia');
  assert.equal(formatCalendarDay('2027-12-28'), 'wt., 28 grudnia 2027');
});

test('a sample day for today does not get stuck on a weekend', () => {
  assert.equal(workingDay(Date.UTC(2026, 11, 26, 9), 0), '2026-12-28');
});
