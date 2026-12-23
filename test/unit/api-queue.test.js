import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeEnquiryStatus } from '../../public/js/api.js';

test('a second change waits for the first and carries the copy the first one created', async (context) => {
  const sent = [];
  context.mock.method(globalThis, 'fetch', (path, { headers }) => {
    const { promise, resolve } = Promise.withResolvers();
    sent.push({ copy: headers['X-Panel-Copy'], reply: (status, body) => resolve(Response.json(body, { status })) });
    return promise;
  });
  const settle = () => new Promise((resolve) => { setImmediate(resolve); });

  const first = changeEnquiryStatus('wiata', 'read');
  const second = changeEnquiryStatus('ogrodek', 'quoted');
  const third = changeEnquiryStatus('naczepa', 'quoted');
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
