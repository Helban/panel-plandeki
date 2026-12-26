import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSecret, readSession, sessionCookie } from '../../src/api/session.js';

const copyId = 'a'.repeat(64);

test('the session survives the trip through the cookie, and each language has its own', () => {
  const [polish, english] = [{ copyId, secret: createSecret() }, { copyId, secret: createSecret() }];
  const [polishPair, englishPair] = [sessionCookie(polish, 'pl'), sessionCookie(english, 'en')].map((cookie) => cookie.split(';')[0]);
  for (const header of [`other=1; ${polishPair}; ${englishPair}`, `${englishPair}; ${polishPair}`]) {
    assert.deepEqual([readSession(header, 'pl'), readSession(header, 'en')], [polish, english]);
  }
  assert.deepEqual([readSession(polishPair, 'en'), readSession(englishPair, 'pl')], [null, null]);
});

test('a missing or damaged cookie is no session', () => {
  assert.equal(readSession(null, 'pl'), null);
  assert.equal(readSession('__Host-panel=', 'pl'), null);
  assert.equal(readSession(`__Host-panel=${copyId}`, 'pl'), null);
  assert.equal(readSession(`__Host-panel=${copyId}.${'g'.repeat(64)}`, 'pl'), null);
});
