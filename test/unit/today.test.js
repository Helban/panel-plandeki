import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayInPoland } from '../../src/domain/orders.js';
import { samplePanel } from '../../src/domain/sample-data.js';
import { workingDay } from '../../src/domain/sample-days.js';
import { todayView, weekOf } from '../../src/domain/today.js';

const DAY_MS = 24 * 60 * 60 * 1000;
// A Thursday.
const NOW = Date.UTC(2026, 11, 24, 9);

test('the week runs from Monday to Sunday, by the calendar in Poland', () => {
  assert.deepEqual(weekOf(NOW), { from: '2026-12-21', to: '2026-12-27' });
  assert.deepEqual(weekOf(Date.parse('2026-12-27T22:59Z')), { from: '2026-12-21', to: '2026-12-27' });
  assert.deepEqual(weekOf(Date.parse('2026-12-27T23:01Z')), { from: '2026-12-28', to: '2027-01-03' });
  assert.deepEqual(weekOf(Date.parse('2027-03-28T12:00Z')), { from: '2027-03-22', to: '2027-03-28' });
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
  }, NOW);
  assert.deepEqual(unanswered, ['null', 'draft', 'waiting', 'withdrawn']);
  assert.deepEqual([toApprove, thisWeek, late], [[1], [3, 7], [1, 2]]);
  assert.deepEqual(accepted, [3, 5]);
});

test('the sample data gives the owner something to look at, whatever day it is', () => {
  const HALF_DAYS_IN_TWO_YEARS = 4 * 365;
  for (let shift = 0; shift < HALF_DAYS_IN_TWO_YEARS; shift++) {
    const now = NOW + shift * (DAY_MS / 2);
    const { today } = samplePanel(now, 'owner');
    assert.deepEqual([today.unanswered.length, today.toApprove, today.late.length], [5, [45], 1], new Date(now).toISOString());
    assert.equal(today.accepted.length, 4, new Date(now).toISOString());
    const tomorrow = now + DAY_MS;
    // From Friday to Sunday the next working day is in another week.
    if (workingDay(now, 1) === dayInPoland(tomorrow) && weekOf(now).to >= dayInPoland(tomorrow)) assert.deepEqual(today.thisWeek, [43], new Date(now).toISOString());
  }
});
