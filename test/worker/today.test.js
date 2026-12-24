import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { enquiryIn, newVisitor, openLink, quoteIn, startServer } from './visitor.js';

const SAMPLE_ORDER = 44;

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

const cardOf = ({ answer }, id) => answer.customers.find((customer) => customer.id === id);

test('only the owner gets the numbers of the day', async () => {
  const visitor = newVisitor(server);
  assert.equal((await visitor.open()).answer.today, undefined);
  assert.deepEqual((await visitor.as('owner')).answer.today.toApprove, [45]);
  assert.equal((await visitor.as('crew')).answer.today, undefined);
});

test('the numbers follow what happens to a quote', async () => {
  const visitor = newVisitor(server);
  const today = async () => {
    const { answer } = await visitor.as('owner');
    await visitor.as('office');
    return answer.today;
  };
  const before = await today();
  const { number } = enquiryIn(await visitor.prepare('ogrodek'), 'ogrodek').quote;
  assert.ok((await today()).unanswered.includes('ogrodek'), 'a draft is no answer yet');
  const { linkSecret, total } = quoteIn(await visitor.sendQuote(number), number);
  const sent = await today();
  assert.ok(!sent.unanswered.includes('ogrodek'));
  assert.equal(sent.unanswered.length, before.unanswered.length - 1);
  assert.equal(sent.acceptedNet, before.acceptedNet);
  await openLink(server, { copyId: visitor.shownCopy, secret: linkSecret }).accept();
  const accepted = await today();
  assert.deepEqual([accepted.accepted.length, accepted.acceptedNet], [before.accepted.length + 1, before.acceptedNet + total.net]);
});

test('an order moved to its last stage is no longer late', async () => {
  const visitor = newVisitor(server);
  const [late] = (await visitor.as('owner')).answer.today.late;
  assert.deepEqual((await visitor.move(late, 'done')).answer.today.late, []);
  const yesterday = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString().slice(0, 10);
  assert.deepEqual((await visitor.setDay(SAMPLE_ORDER, yesterday)).answer.today.late, [SAMPLE_ORDER]);
});

test('the card of a customer tells about all their enquiries, the latest first', async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  const card = cardOf(await visitor.open(), 'siedem-sekow');
  assert.deepEqual([card.name, card.phone, card.taxId], ['Skład Drewna Siedem Sęków', '000 000 001', '0000000001']);
  assert.deepEqual([...new Set(card.history.map(({ enquiry }) => enquiry.id))], ['wiata', 'brama-hali']);
  assert.deepEqual([card.history[0].kind, card.history.at(-1).kind], ['enquiryRead', 'enquiryReceived']);
  const times = card.history.map(({ at }) => at);
  assert.deepEqual(times, times.toSorted((a, b) => b - a));
});

test('a sender nobody knows gets a card of their own', async () => {
  const visitor = newVisitor(server);
  const { answer } = await visitor.submit({ message: 'Prosimy o dwie plandeki', byHand: true });
  assert.equal(answer.customers.length, 5);
  const [added] = answer.enquiries;
  assert.deepEqual(cardOf({ answer }, added.customer.id).history.map(({ kind }) => kind), ['lineAdded', 'enquiryReceived']);
});
