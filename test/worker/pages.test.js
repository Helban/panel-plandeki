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

test('only the start pages of the public address may be found by a search engine', async () => {
  assert.equal(await robotsOf(`${ORIGIN}/`), null);
  assert.equal(await robotsOf(`${ORIGIN}/en/`), null);
  assert.equal(await robotsOf(`${ORIGIN}/en/?start=orders`), null);
  assert.equal(await robotsOf(`${ORIGIN}/en/quote`), 'noindex');
  assert.equal(await robotsOf(`${ORIGIN}/?start=zlecenia`), null);
  assert.equal(await robotsOf(`${ORIGIN}/oferta`), 'noindex');
  assert.equal(await robotsOf(`${ORIGIN}/api/panel`), 'noindex');
  for (const path of ['/no-such-page', '/js/app.js', '/css/base.css', '/fonts/LICENSE.txt', '/js/texts/en.js', '/documents/sales-tunnel.pdf', '/dokumenty/oslony-stodoly.pdf']) assert.equal(await robotsOf(`${ORIGIN}${path}`), 'noindex', path);
  for (const path of ['/', '/en/']) assert.equal(await robotsOf(`https://panel-check.test${path}`), 'noindex', path);
});

test('the other ways to write the address of a page lead to the page, so none of them can be found on its own', async () => {
  const ways = { '/en': '/en/', '/en/index.html': '/en/', '/en/quote.html': '/en/quote', '/en/quote/': '/en/quote', '/oferta.html': '/oferta', '/index.html': '/' };
  for (const [path, page] of Object.entries(ways)) {
    const reply = await server.fetch(`${ORIGIN}${path}`, { redirect: 'manual' });
    assert.deepEqual([reply.status, new URL(reply.headers.get('Location'), ORIGIN).pathname], [307, page], path);
  }
});

test('the pages keep the headers of static files after going through the Worker', async () => {
  for (const path of ['/', '/oferta', '/en/', '/en/quote']) {
    const reply = await server.fetch(`${ORIGIN}${path}`);
    assert.match(reply.headers.get('Content-Security-Policy') ?? '', /default-src 'self'/, path);
    assert.equal(reply.headers.get('X-Content-Type-Options'), 'nosniff', path);
    assert.match(await reply.text(), /https:\/\/helban\.dev\//, path);
  }
});
