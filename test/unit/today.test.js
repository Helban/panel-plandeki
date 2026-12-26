import assert from 'node:assert/strict';
import { test } from 'node:test';
import { samplePanel } from '../../src/domain/sample-data.js';
import { workingDay } from '../../src/domain/sample-days.js';
import { todayView, weekOf } from '../../src/domain/today.js';
import { editionIn, LANGUAGES } from '../../src/editions/index.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const POLISH = editionIn('pl');
// A Thursday.
const NOW = Date.UTC(2026, 11, 24, 9);

test('the week runs from Monday to Sunday, by the calendar in Poland', () => {
  assert.deepEqual(weekOf(NOW, POLISH), { from: '2026-12-21', to: '2026-12-27' });
  assert.deepEqual(weekOf(Date.parse('2026-12-27T22:59Z'), POLISH), { from: '2026-12-21', to: '2026-12-27' });
  assert.deepEqual(weekOf(Date.parse('2026-12-27T23:01Z'), POLISH), { from: '2026-12-28', to: '2027-01-03' });
  assert.deepEqual(weekOf(Date.parse('2027-03-28T12:00Z'), POLISH), { from: '2027-03-22', to: '2027-03-28' });
});

const quote = (number, status, change) => ({ number, status, answeredAt: null, ...change });
const order = (number, day, { isLate = false, stage = 'ready' } = {}) => ({ number, day, isLate, stage });

test('every list takes in exactly what its name says', () => {
  const statuses = [null, 'draft', 'waiting', 'withdrawn', 'sent', 'accepted', 'rejected'];
  const { unanswered, toApprove, thisWeek, late, accepted } = todayView({
    enquiries: statuses.map((status) => ({ id: String(status), quote: status && { status } })),
    quotes: [
      quote(1, 'waiting'),
      quote(2, 'draft'),
      quote(3, 'accepted', { answeredAt: NOW - 30 * DAY_MS }),
      quote(4, 'accepted', { answeredAt: NOW - 30 * DAY_MS - 1 }),
      quote(5, 'accepted', { answeredAt: NOW }),
      quote(6, 'rejected', { answeredAt: NOW }),
    ],
    orders: [
      order(1, '2026-12-20', { isLate: true }), order(2, '2026-12-23', { isLate: true }), order(3, '2026-12-27'), order(4, '2026-12-28'),
      order(5, ''), order(6, '2026-12-21', { stage: 'done' }), order(7, '2026-12-24', { stage: 'toSew' }), order(8, '2026-12-26', { stage: 'done' }),
    ],
  }, NOW, POLISH);
  assert.deepEqual(unanswered, ['null', 'draft', 'waiting', 'withdrawn']);
  assert.deepEqual([toApprove, thisWeek, late], [[1], [3, 7], [1, 2]]);
  assert.deepEqual(accepted, [3, 5]);
});

for (const language of LANGUAGES) test(`the sample data gives the owner something to look at, whatever day it is: ${language}`, () => {
  const edition = editionIn(language);
  // Every seventh hour for two years comes to every hour of the day, the ones around midnight too.
  const STEP_MS = 7 * 60 * 60 * 1000;
  for (let now = NOW; now < NOW + 2 * 365 * DAY_MS; now += STEP_MS) {
    const { today } = samplePanel(now, edition, 'owner');
    assert.deepEqual([today.unanswered.length, today.toApprove, today.late.length], [6, [45], 1], new Date(now).toISOString());
    assert.equal(today.accepted.length, 4, new Date(now).toISOString());
    // From the first free day before a Monday on, nobody works any more this week.
    const isWorkLeft = workingDay(Date.parse(edition.dayOf(now)), 0, edition) <= weekOf(now, edition).to;
    assert.deepEqual(today.thisWeek, isWorkLeft ? [43] : [], new Date(now).toISOString());
  }
});
