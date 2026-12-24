import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { enquiryIn, newVisitor, openLink, quoteIn, startServer } from './visitor.js';

const SAMPLE_ORDER = 44;

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

const guideOf = ({ answer }) => answer.guide;

const accept = async (visitor, enquiryId) => {
  const { number } = enquiryIn(await visitor.prepare(enquiryId), enquiryId).quote;
  const { linkSecret } = quoteIn(await visitor.sendQuote(number), number);
  await openLink(server, { copyId: visitor.shownCopy, secret: linkSecret }).accept();
  return number;
};

test('the guide follows what the visitor has done, step by step, and survives a refresh', async () => {
  const visitor = newVisitor(server);
  assert.deepEqual(guideOf(await visitor.open()), { done: [], enquiryId: 'wiata', orderNumber: null });
  assert.deepEqual(guideOf(await visitor.read('wiata')).done, ['read']);
  assert.deepEqual(guideOf(await visitor.correct('wiata-2', 'heightMm', 3000)).done, ['read', 'fill']);
  const number = await accept(visitor, 'wiata');
  assert.deepEqual(guideOf(await visitor.open()), { done: ['read', 'fill', 'accept'], enquiryId: 'wiata', orderNumber: number });
  await visitor.move(number, 'inSewing');
  assert.ok(!guideOf(await visitor.as('crew')).done.includes('crew'), 'the office moving an order is not the crew');
  assert.deepEqual(guideOf(await visitor.move(number, 'ready')), { done: ['read', 'fill', 'accept', 'crew'], enquiryId: 'wiata', orderNumber: number });
});

test('the history of the sample orders does not count as steps of the visitor', async () => {
  const visitor = newVisitor(server);
  assert.deepEqual(guideOf(await visitor.move(SAMPLE_ORDER, 'ready')).done, []);
  assert.deepEqual(guideOf(await visitor.as('owner')).done, []);
});

test('somebody who takes another enquiry is guided with that one', async () => {
  const visitor = newVisitor(server);
  assert.deepEqual(guideOf(await visitor.correct('ogrodek-1', 'quantity', 3)), { done: ['read', 'fill'], enquiryId: 'ogrodek', orderNumber: null });
  const own = guideOf(await visitor.submit({ message: 'Prosimy o plandekę', byHand: true }));
  assert.deepEqual(own, { done: ['read'], enquiryId: 'nowe-1', orderNumber: null });
});
