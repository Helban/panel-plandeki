import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ORIGIN, startServer } from './visitor.js';

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

const robotsOf = async (address) => {
  const reply = await server.fetch(address);
  await reply.body.cancel();
  return reply.headers.get('X-Robots-Tag');
};

test('only the start page of the public address may be found by a search engine', async () => {
  assert.equal(await robotsOf(`${ORIGIN}/`), null);
  assert.equal(await robotsOf(`${ORIGIN}/?start=zlecenia`), null);
  assert.equal(await robotsOf(`${ORIGIN}/oferta`), 'noindex');
  assert.equal(await robotsOf(`${ORIGIN}/api/panel`), 'noindex');
  for (const path of ['/no-such-page', '/js/app.js', '/css/base.css', '/fonts/LICENSE.txt']) assert.equal(await robotsOf(`${ORIGIN}${path}`), 'noindex', path);
  assert.equal(await robotsOf('https://panel-check.test/'), 'noindex');
});

test('the pages keep the headers of static files after going through the Worker', async () => {
  for (const path of ['/', '/oferta']) {
    const reply = await server.fetch(`${ORIGIN}${path}`);
    assert.match(reply.headers.get('Content-Security-Policy') ?? '', /default-src 'self'/, path);
    assert.equal(reply.headers.get('X-Content-Type-Options'), 'nosniff', path);
    assert.match(await reply.text(), /https:\/\/helban\.dev\//, path);
  }
});
