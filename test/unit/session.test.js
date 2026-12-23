import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSecret, readSession, sessionCookie } from '../../src/api/session.js';

const copyId = 'a'.repeat(64);

test('the session survives the trip through the cookie', () => {
  const secret = createSecret();
  const [pair] = sessionCookie({ copyId, secret }).split(';');
  assert.deepEqual(readSession(`other=1; ${pair}`), { copyId, secret });
});

test('a missing or damaged cookie is no session', () => {
  assert.equal(readSession(null), null);
  assert.equal(readSession('__Host-panel='), null);
  assert.equal(readSession(`__Host-panel=${copyId}`), null);
  assert.equal(readSession(`__Host-panel=${copyId}.${'g'.repeat(64)}`), null);
});
