import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { newVisitor, startServer, statusOf, tablesOf } from './visitor.js';

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

const listCopies = () => server.getWorker('panel-plandeki').listDurableObjectIds('VisitorCopy');

test('looking around creates no copy and sets no cookie', async () => {
  const before = await listCopies();
  const opened = await newVisitor(server).open();
  assert.equal(opened.answer.copy, null);
  assert.equal(opened.setCookie, null);
  assert.deepEqual(await listCopies(), before);
});

test('a change survives a refresh and stays invisible to another visitor', async () => {
  const first = newVisitor(server);
  const second = newVisitor(server);
  await first.setStatus('wiata', 'read');
  await second.setStatus('ogrodek', 'quoted');

  assert.equal(statusOf(await first.open(), 'wiata'), 'read');
  assert.equal(statusOf(await second.open(), 'wiata'), 'new');
  assert.equal(statusOf(await first.open(), 'ogrodek'), 'read');
  assert.equal(statusOf(await newVisitor(server).open(), 'wiata'), 'new');
});

test('the cookie is closed to scripts and to other sites', async () => {
  const { setCookie } = await newVisitor(server).setStatus('wiata', 'read');
  for (const attribute of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) assert.ok(setCookie.includes(attribute));
});

test('the id of a copy without its secret opens nothing', async () => {
  const owner = newVisitor(server);
  await owner.setStatus('wiata', 'read');
  const thief = newVisitor(server);
  thief.cookie = `__Host-panel=${owner.shownCopy}.${'0'.repeat(64)}`;

  assert.equal((await thief.open()).status, 410);
  assert.equal((await thief.setStatus('wiata', 'quoted')).status, 410);
  await thief.send('POST', '/api/start-over');
  assert.equal(statusOf(await owner.open(), 'wiata'), 'read');
});

test('an id that was never issued is an expired copy', async () => {
  const visitor = newVisitor(server);
  visitor.cookie = `__Host-panel=${'f'.repeat(64)}.${'0'.repeat(64)}`;
  assert.deepEqual((await visitor.open()).answer, { error: 'copyExpired' });
});

test('a change is refused from another site and for an unknown status or enquiry', async () => {
  const visitor = newVisitor(server);
  assert.equal((await visitor.setStatus('wiata', 'read', { headers: { Origin: 'https://elsewhere.test' } })).status, 403);
  const before = await listCopies();
  assert.equal((await visitor.setStatus('wiata', 'sold')).status, 422);
  assert.equal((await visitor.setStatus('no-such-enquiry', 'read')).status, 422);
  assert.equal(visitor.cookie, null);

  const orphans = (await listCopies()).filter((id) => !before.includes(id));
  for (const id of orphans) assert.deepEqual(await tablesOf(server, id), []);
});

test('starting over deletes the copy and an old cookie does not bring it back', async () => {
  const visitor = newVisitor(server);
  await visitor.setStatus('wiata', 'read');
  const { cookie: oldCookie, shownCopy } = visitor;
  assert.deepEqual(await tablesOf(server, shownCopy), ['customers', 'enquiries', 'meta']);

  const fresh = await visitor.send('POST', '/api/start-over');
  assert.equal(fresh.answer.copy, null);

  visitor.cookie = oldCookie;
  visitor.shownCopy = shownCopy;
  assert.equal((await visitor.open()).status, 410);
  assert.equal((await visitor.setStatus('wiata', 'read')).status, 410);
  assert.deepEqual(await tablesOf(server, shownCopy), []);
});

test('a tab showing a copy whose cookie is gone does not get a new copy', async () => {
  const visitor = newVisitor(server);
  await visitor.setStatus('wiata', 'read');
  visitor.cookie = null;
  assert.equal((await visitor.setStatus('wiata', 'quoted')).status, 410);
});

test('starting over in a tab left behind shows the newer copy instead of deleting it', async () => {
  const visitor = newVisitor(server);
  await visitor.setStatus('wiata', 'read');
  const abandonedCopy = visitor.shownCopy;
  await visitor.send('POST', '/api/start-over');
  await visitor.setStatus('wiata', 'quoted');
  const newerCopy = visitor.shownCopy;

  visitor.shownCopy = abandonedCopy;
  const { answer } = await visitor.send('POST', '/api/start-over');
  assert.equal(answer.copy, newerCopy);
  assert.equal(statusOf(await visitor.open(), 'wiata'), 'quoted');
});

test('nothing is offered to search engines', async () => {
  for (const path of ['/', '/js/app.js', '/api/panel', '/no-such-page']) {
    const reply = await server.fetch(`http://panel.test${path}`);
    assert.equal(reply.headers.get('X-Robots-Tag'), 'noindex', path);
    await reply.body?.cancel();
  }
});
