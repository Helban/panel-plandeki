import assert from 'node:assert/strict';
import { test } from 'node:test';
import { correctLine } from '../../public/js/api.js';

test('a second change waits for the first and carries the copy the first one created', async (context) => {
  const sent = [];
  context.mock.method(globalThis, 'fetch', (path, { headers }) => {
    const { promise, resolve } = Promise.withResolvers();
    sent.push({ copy: headers['X-Panel-Copy'], reply: (status, body) => resolve(Response.json(body, { status })) });
    return promise;
  });
  const settle = () => new Promise((resolve) => { setImmediate(resolve); });

  const first = correctLine('ogrodek-1', 'quantity', 3);
  const second = correctLine('ogrodek-1', 'widthMm', 3000);
  const third = correctLine('ogrodek-1', 'heightMm', 3000);
  await settle();
  assert.equal(sent.length, 1);

  sent[0].reply(200, { copy: 'copy-1' });
  await first;
  await settle();
  assert.deepEqual(sent.map(({ copy }) => copy), [undefined, 'copy-1']);

  sent[1].reply(422, { error: 'badRequest' });
  await assert.rejects(second, { code: 'badRequest' });
  await settle();
  assert.equal(sent.length, 3);
  sent[2].reply(200, { copy: 'copy-1' });
  await third;
});
