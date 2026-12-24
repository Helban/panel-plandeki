import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { SAMPLE_MESSAGES } from '../../src/domain/sample-messages.js';
import { startStandIns } from './stand-ins.js';
import { CHECK_KEY, newVisitor, startServer } from './visitor.js';

const TWELVE = SAMPLE_MESSAGES.wiata.replace('6 sztuk', '12 sztuk');
const NOT_VERIFIED = [403, { error: 'notVerified' }];

let standIns;
let server;
let serverWithoutKey;
before(async () => {
  standIns = await startStandIns();
  server = await startServer({ services: standIns.services });
  serverWithoutKey = await startServer({ services: standIns.services, checkKey: '' });
});
after(async () => {
  await server.close();
  await serverWithoutKey.close();
  standIns.close();
});
beforeEach(() => {
  standIns.calls.anthropic.length = 0;
  standIns.calls.turnstile.length = 0;
});

const submitWith = async (visitor, key, token = null) => {
  const { status, answer } = await visitor.submit({ message: TWELVE, token }, { headers: { 'X-Check-Key': key } });
  return { status, answer };
};

test('the key of the weekly check takes the place of the human check', async () => {
  const { status, answer } = await submitWith(newVisitor(server), CHECK_KEY);
  assert.deepEqual([status, answer.enquiries[0].readingOrigin], [200, 'live']);
  assert.deepEqual([standIns.calls.turnstile.length, standIns.calls.anthropic.length], [0, 1]);
});

test('a wrong key opens nothing, and the human check still decides', async () => {
  for (const key of ['', 'x', CHECK_KEY.slice(0, -1), `${CHECK_KEY}x`, CHECK_KEY.toUpperCase()]) {
    const { status, answer } = await submitWith(newVisitor(server), key);
    assert.deepEqual([status, answer], NOT_VERIFIED, key);
  }
  assert.equal(standIns.calls.anthropic.length, 0);
  assert.equal((await submitWith(newVisitor(server), 'x', 'human')).answer.enquiries[0].readingOrigin, 'live');
});

test('a server without a key lets nobody past the human check', async () => {
  for (const key of ['', 'undefined', 'null', CHECK_KEY]) {
    const { status, answer } = await submitWith(newVisitor(serverWithoutKey), key);
    assert.deepEqual([status, answer], NOT_VERIFIED, key);
  }
  assert.equal(standIns.calls.anthropic.length, 0);
});

test('the key does not lift the limit of readings', async () => {
  const visitor = newVisitor(server);
  // One more than a minute allows for one address and than one copy has.
  const problems = [];
  for (let reading = 0; reading < 6; reading++) problems.push((await submitWith(visitor, CHECK_KEY)).answer.enquiries[0].readingProblem);
  assert.notEqual(problems.at(-1), null);
  assert.ok(standIns.calls.anthropic.length <= 5);
});
