import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { enquiryIn, newVisitor, ORIGIN, startServer, statusOf, tablesOf } from './visitor.js';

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
  await first.read('wiata');
  await second.correct('ogrodek-1', 'quantity', 5);

  assert.equal(statusOf(await first.open(), 'wiata'), 'read');
  assert.equal(statusOf(await second.open(), 'wiata'), 'new');
  assert.equal(enquiryIn(await first.open(), 'ogrodek').lines[0].quantity, 2);
  assert.equal(statusOf(await newVisitor(server).open(), 'wiata'), 'new');
});

test('the cookie is closed to scripts and to other sites', async () => {
  const { setCookie } = await newVisitor(server).read('wiata');
  for (const attribute of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) assert.ok(setCookie.includes(attribute));
});

test('the id of a copy without its secret opens nothing', async () => {
  const owner = newVisitor(server);
  await owner.read('wiata');
  const thief = newVisitor(server);
  thief.cookie = `__Host-panel=${owner.shownCopy}.${'0'.repeat(64)}`;

  assert.equal((await thief.open()).status, 410);
  assert.equal((await thief.correct('ogrodek-1', 'quantity', 5)).status, 410);
  await thief.send('POST', '/api/start-over');
  assert.equal(statusOf(await owner.open(), 'wiata'), 'read');
});

test('an id that was never issued is an expired copy', async () => {
  const visitor = newVisitor(server);
  visitor.cookie = `__Host-panel=${'f'.repeat(64)}.${'0'.repeat(64)}`;
  assert.deepEqual((await visitor.open()).answer, { error: 'copyExpired' });
});

test('a change is refused from another site and for something we do not have', async () => {
  const visitor = newVisitor(server);
  assert.equal((await visitor.read('wiata', { headers: { Origin: 'https://elsewhere.test' } })).status, 403);
  const before = await listCopies();
  assert.equal((await visitor.read('no-such-enquiry')).status, 422);
  assert.equal((await visitor.correct('no-such-line', 'quantity', 1)).status, 422);
  assert.equal((await visitor.correct('ogrodek-1', 'price_net', 1)).status, 422);
  assert.equal(visitor.cookie, null);

  const orphans = (await listCopies()).filter((id) => !before.includes(id));
  for (const id of orphans) assert.deepEqual(await tablesOf(server, id), []);
});

test('starting over deletes the copy and an old cookie does not bring it back', async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  const { cookie: oldCookie, shownCopy } = visitor;
  assert.ok((await tablesOf(server, shownCopy)).includes('meta'));

  const fresh = await visitor.send('POST', '/api/start-over');
  assert.equal(fresh.answer.copy, null);

  visitor.cookie = oldCookie;
  visitor.shownCopy = shownCopy;
  assert.equal((await visitor.open()).status, 410);
  assert.equal((await visitor.read('wiata')).status, 410);
  assert.deepEqual(await tablesOf(server, shownCopy), []);
});

test('a tab showing a copy whose cookie is gone does not get a new copy', async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  visitor.cookie = null;
  assert.equal((await visitor.correct('ogrodek-1', 'quantity', 5)).status, 410);
});

test('starting over in a tab left behind shows the newer copy instead of deleting it', async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  const abandonedCopy = visitor.shownCopy;
  await visitor.send('POST', '/api/start-over');
  await visitor.correct('ogrodek-1', 'quantity', 5);
  const newerCopy = visitor.shownCopy;

  visitor.shownCopy = abandonedCopy;
  const { answer } = await visitor.send('POST', '/api/start-over');
  assert.equal(answer.copy, newerCopy);
  assert.equal(enquiryIn(await visitor.open(), 'ogrodek').lines[0].quantity, 5);
});

test('nothing is offered to search engines', async () => {
  for (const path of ['/', '/oferta', '/js/app.js', '/api/panel', '/no-such-page']) {
    const reply = await server.fetch(`${ORIGIN}${path}`);
    assert.equal(reply.headers.get('X-Robots-Tag'), 'noindex', path);
    await reply.body?.cancel();
  }
});

test('plain http goes to https, where the cookie can be kept', async () => {
  for (const path of ['/', '/oferta', '/api/panel']) {
    const reply = await server.fetch(`http://panel.test${path}`, { redirect: 'manual' });
    assert.deepEqual([reply.status, reply.headers.get('Location')], [308, `${ORIGIN}${path}`]);
  }
});

test('both pages keep the security headers of a static file', async () => {
  for (const [path, title] of [['/', /panel zamówień/], ['/oferta', /<title>Oferta/]]) {
    const reply = await server.fetch(`${ORIGIN}${path}`);
    assert.equal(reply.headers.get('X-Frame-Options'), 'DENY');
    assert.equal(
      reply.headers.get('Content-Security-Policy'),
      "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; "
        + "img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    );
    assert.match(await reply.text(), title);
  }
});

test('a tab showing another copy than the cookie opens is told so, not switched', async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  const { shownCopy } = visitor;
  await visitor.send('POST', '/api/start-over');
  visitor.shownCopy = shownCopy;
  assert.deepEqual((await visitor.open()).answer, { error: 'copyExpired' });
});
