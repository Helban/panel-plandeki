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

const wayOf = ({ answer: { guide: { enquiry, orderNumber, hasCrewMoved } } }) =>
  [enquiry.id, enquiry.isRead, enquiry.isComplete, enquiry.quote?.status ?? null, orderNumber, hasCrewMoved];

test('the guide follows what the visitor has done, step by step, and survives a refresh', async () => {
  const visitor = newVisitor(server);
  assert.deepEqual(wayOf(await visitor.open()), ['wiata', false, false, null, null, false]);
  assert.deepEqual(wayOf(await visitor.read('wiata')), ['wiata', true, false, null, null, false]);
  assert.deepEqual(wayOf(await visitor.correct('wiata-2', 'heightMm', 3000)), ['wiata', true, true, null, null, false]);
  const number = await accept(visitor, 'wiata');
  assert.deepEqual(wayOf(await visitor.open()), ['wiata', true, true, 'accepted', number, false]);
  await visitor.move(number, 'inSewing');
  assert.equal(guideOf(await visitor.as('crew')).hasCrewMoved, false, 'the office moving an order is not the crew');
  assert.deepEqual(wayOf(await visitor.move(number, 'ready')), ['wiata', true, true, 'accepted', number, true]);
});

test('the history of the sample orders does not count as steps of the visitor', async () => {
  const visitor = newVisitor(server);
  await visitor.move(SAMPLE_ORDER, 'ready');
  assert.deepEqual(wayOf(await visitor.as('owner')), ['wiata', false, false, null, null, false]);
});

test('the crew hears about a waiting quote, so that the way back leads to it', async () => {
  const visitor = newVisitor(server);
  await visitor.correct('ogrodek-1', 'quantity', 30);
  const { number } = enquiryIn(await visitor.prepare('ogrodek'), 'ogrodek').quote;
  assert.deepEqual(guideOf(await visitor.as('crew')).enquiry, { id: 'ogrodek', isRead: true, isComplete: true, quote: { number, status: 'waiting' } });
});

test('nobody is led on with a message that cannot get a price', async () => {
  const visitor = newVisitor(server);
  assert.deepEqual(wayOf(await visitor.correct('ogrodek-1', 'quantity', 3)).slice(0, 3), ['ogrodek', true, true]);
  assert.equal(guideOf(await visitor.submit({ message: 'Prosimy o plandekę', byHand: true })).enquiry.id, 'nowe-1');
  assert.equal(guideOf(await visitor.removeLine('nowe-1-1')).enquiry.id, 'ogrodek');
});
