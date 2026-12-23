import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { newVisitor, startServer, statusOf, tablesOf } from './visitor.js';

const LIFETIME_SECONDS = 2;
const POLL_MS = 100;
const DEADLINE_MS = 10_000;

let server;
before(async () => { server = await startServer({ lifetimeSeconds: LIFETIME_SECONDS }); });
after(() => server.close());

const waitUntilEmpty = async (copyId) => {
  const deadline = Date.now() + DEADLINE_MS;
  while ((await tablesOf(server, copyId)).length > 0) {
    if (Date.now() > deadline) throw new Error('The alarm did not remove the copy');
    await sleep(POLL_MS);
  }
};

test('the alarm removes a copy nobody visits, and the visitor hears about it', async () => {
  const visitor = newVisitor(server);
  await visitor.setStatus('wiata', 'read');
  await waitUntilEmpty(visitor.shownCopy);
  assert.deepEqual((await visitor.open()).answer, { error: 'copyExpired' });
});

test('a change moves the removal further away', async () => {
  const visitor = newVisitor(server);
  await visitor.setStatus('wiata', 'read');
  await sleep(LIFETIME_SECONDS * 700);
  await visitor.setStatus('wiata', 'quoted');
  await sleep(LIFETIME_SECONDS * 700);
  assert.equal(statusOf(await visitor.open(), 'wiata'), 'quoted');
});

// The platform can drop a long overdue alarm, so a visit has to notice the age by itself.
const OUTDATED = {
  'of an older version': 'UPDATE meta SET version = version - 1',
  'past its lifetime': 'UPDATE meta SET updated_at = 0',
};
const VISITS = {
  'opening the panel': (visitor) => visitor.open(),
  'changing something': (visitor) => visitor.setStatus('wiata', 'quoted'),
};

for (const [age, makeOutdated] of Object.entries(OUTDATED)) {
  for (const [visit, act] of Object.entries(VISITS)) {
    test(`${visit} removes a copy ${age}`, async () => {
      const visitor = newVisitor(server);
      await visitor.setStatus('wiata', 'read');
      const { shownCopy } = visitor;
      const storage = await server.getWorker('panel-plandeki').getDurableObjectStorage('VisitorCopy', { id: shownCopy });
      await storage.exec(makeOutdated);
      assert.equal((await act(visitor)).status, 410);
      assert.deepEqual(await tablesOf(server, shownCopy), []);
    });
  }
}
