import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { newVisitor, startServer } from './visitor.js';

const COPIES_PER_MINUTE = 20;

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

test('one address cannot create copies without end, and can still look around', async () => {
  const statuses = [];
  for (let attempt = 0; attempt <= COPIES_PER_MINUTE; attempt++) {
    statuses.push((await newVisitor(server).read('wiata', { headers: { 'CF-Connecting-IP': '203.0.113.1' } })).status);
  }
  assert.deepEqual(statuses, [...Array(COPIES_PER_MINUTE).fill(200), 429]);
  assert.equal((await newVisitor(server).open()).status, 200);
});
