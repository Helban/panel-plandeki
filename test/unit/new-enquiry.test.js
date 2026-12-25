import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { addingEnquiry } from '../../src/api/new-enquiry.js';

afterEach(() => mock.restoreAll());

const environmentWith = (reader) => ({
  TIMEOUTS_MS: { turnstile: 100 },
  LIMITS: { readingsPerCopy: 5, readingsPerAddress: 20, readingsPerDay: 50 },
  READERS: { newUniqueId: () => 'id', get: () => reader },
  READING_BURSTS: { limit: async () => ({ success: true }) },
  DAILY_USE: { getByName: () => ({ reserve: async () => true }) },
});

const copyWithPlaces = () => ({
  reserveReading: mock.fn(async () => ({ ok: true, isReserved: true })),
  returnReading: mock.fn(async () => {}),
  addPaidEnquiry: mock.fn(async (secret, submission) => submission),
});

test('a reader stopped in the middle of a reading leaves an empty form and gives the place back', async () => {
  mock.method(globalThis, 'fetch', async () => Response.json({ success: true }));
  mock.method(console, 'error', () => {});
  const stopped = { read: async () => { throw new Error('Durable Object reset because its code was updated.'); } };
  const call = { request: new Request('https://panel.test/api/enquiries', { method: 'POST' }), env: environmentWith(stopped) };
  const copy = copyWithPlaces();

  const add = await addingEnquiry(call, { text: '4 sztuki 3 x 2 m', isByHand: false, token: 'human', hasDocument: false });
  const { message, reading } = await add(copy, { secret: 'secret' });
  assert.equal(message, '4 sztuki 3 x 2 m');
  assert.deepEqual(reading, { origin: 'manual', raw: null, model: null, problem: 'unavailable' });
  assert.equal(copy.returnReading.mock.callCount(), 1);
});
