import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { enquiryIn, newVisitor, startServer } from './visitor.js';

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

test('reading, choosing the height and refreshing gives the price from the script', async () => {
  const visitor = newVisitor(server);
  const read = enquiryIn(await visitor.read('wiata'), 'wiata');
  assert.equal(read.total, null);
  assert.deepEqual(read.lines[1].issues, [{ kind: 'missing', field: 'heightMm', blocking: true }]);

  await visitor.correct('wiata-2', 'heightMm', 3000);
  const refreshed = enquiryIn(await visitor.open(), 'wiata');
  assert.equal(refreshed.lines[1].heightMm, 3000);
  assert.deepEqual(refreshed.total, { net: 475500, vat: 109365, gross: 584865 });
});

test('reading again does not undo a correction', async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  await visitor.correct('wiata-1', 'quantity', 12);
  assert.deepEqual(await visitor.read('wiata').then(({ status, answer }) => [status, answer]), [422, { error: 'alreadyRead' }]);
  assert.equal(enquiryIn(await visitor.open(), 'wiata').lines[0].quantity, 12);
});

test('a line can be corrected before anything else was changed', async () => {
  const corrected = await newVisitor(server).correct('ogrodek-1', 'installation', true);
  assert.equal(enquiryIn(corrected, 'ogrodek').lines[0].installation, true);
});
