import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { enquiryIn, newVisitor, openLink, orderIn, quoteIn, startServer, storageOf } from './visitor.js';

const SAMPLE_ORDER = 44;
const day = (daysAway) => new Date(Date.now() + daysAway * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

const told = ({ history }) => history.map(({ actor, kind, linePosition, field, from, to }) =>
  [actor, kind, linePosition && `${linePosition} ${field}`, from, to].filter((part) => part !== undefined && part !== null));

test('the history tells the whole way from the message to the installation', async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  await visitor.correct('wiata-1', 'quantity', 12);
  await visitor.correct('wiata-2', 'heightMm', 3000);
  await visitor.correct('wiata-1', 'installation', false);
  const { number } = enquiryIn(await visitor.prepare('wiata'), 'wiata').quote;
  await visitor.as('owner');
  await visitor.approve(number);
  await visitor.as('office');
  const { linkSecret } = quoteIn(await visitor.sendQuote(number), number);
  await openLink(server, { copyId: visitor.shownCopy, secret: linkSecret }).accept();
  await visitor.setDay(number, day(10));
  await visitor.setDay(number, day(12));
  await visitor.as('crew');
  await visitor.move(number, 'done');
  const moved = orderIn(await visitor.as('office'), number);

  assert.deepEqual([moved.stage, moved.day, moved.address], ['done', day(12), 'ul. Zmyślona 7, 00-000 Zmyślin']);
  assert.deepEqual(told(moved), [
    ['customer', 'enquiryReceived'],
    ['office', 'enquiryRead', 2],
    ['office', 'lineCorrected', '1 quantity', 6, 12],
    ['office', 'lineCorrected', '2 heightMm', 3000],
    ['office', 'lineCorrected', '1 installation', 1, 0],
    ['office', 'quoteWaiting', number],
    ['owner', 'quoteApproved', number],
    ['office', 'quoteSent', number],
    ['customer', 'quoteAccepted', number],
    ['office', 'daySet', '', day(10)],
    ['office', 'daySet', day(10), day(12)],
    ['crew', 'stageMoved', 'toSew', 'done'],
  ]);
  assert.deepEqual(orderIn(await visitor.open(), number), moved);
});

test('a quote taken back and one refused stay in the history of the order that came later', async () => {
  const visitor = newVisitor(server);
  const link = async () => {
    const { number } = enquiryIn(await visitor.prepare('ogrodek'), 'ogrodek').quote;
    const { linkSecret } = quoteIn(await visitor.sendQuote(number), number);
    return { number, customer: openLink(server, { copyId: visitor.shownCopy, secret: linkSecret }) };
  };
  const draft = enquiryIn(await visitor.prepare('ogrodek'), 'ogrodek').quote;
  await visitor.withdraw(draft.number);
  const withdrawn = await link();
  await visitor.withdraw(withdrawn.number);
  await (await link()).customer.reject();
  const { number, customer } = await link();
  await customer.accept();
  const kinds = orderIn(await visitor.open(), number).history.map(({ kind }) => kind);
  assert.deepEqual(kinds.filter((kind) => !['quotePrepared', 'quoteSent'].includes(kind)), [
    'enquiryReceived', 'enquiryRead', 'draftDeleted', 'quoteWithdrawn', 'quoteRejected', 'quoteAccepted',
  ]);
});

test('a change that changes nothing is not an event', async () => {
  const visitor = newVisitor(server);
  const { stage, day: savedDay, history } = orderIn(await visitor.move(SAMPLE_ORDER, 'ready'), SAMPLE_ORDER);
  await visitor.move(SAMPLE_ORDER, stage);
  await visitor.setDay(SAMPLE_ORDER, savedDay);
  await visitor.correct('ogrodek-1', 'quantity', 2);
  const storage = await storageOf(server, visitor.shownCopy);
  assert.deepEqual(await storage.exec("SELECT * FROM events WHERE enquiry_id = 'ogrodek' AND kind = 'lineCorrected'"), []);
  assert.deepEqual(orderIn(await visitor.open(), SAMPLE_ORDER).history, history);
});

test('a refused change leaves neither a trace nor an event', async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  const before = (await visitor.open()).answer;
  assert.equal((await visitor.move(SAMPLE_ORDER, 'cancelled')).status, 422);
  assert.equal((await visitor.move(999, 'ready')).status, 422);
  assert.deepEqual((await visitor.setDay(SAMPLE_ORDER, '2027-02-31')).answer, { error: 'badDay' });
  assert.deepEqual((await visitor.correct('taras-1', 'quantity', 9)).answer, { error: 'lockedByQuote' });
  assert.deepEqual((await visitor.open()).answer, before);
});

test('the day can be taken off, and any stage can follow any other', async () => {
  const visitor = newVisitor(server);
  assert.equal(orderIn(await visitor.setDay(SAMPLE_ORDER, ''), SAMPLE_ORDER).day, '');
  for (const stage of ['done', 'toSew', 'ready', 'inSewing']) {
    assert.equal(orderIn(await visitor.move(SAMPLE_ORDER, stage), SAMPLE_ORDER).stage, stage);
  }
});

test('moving a sample order gives the visitor a copy, and nobody else sees it', async () => {
  const visitor = newVisitor(server);
  await visitor.move(SAMPLE_ORDER, 'done');
  assert.equal(orderIn(await visitor.open(), SAMPLE_ORDER).stage, 'done');
  assert.equal(orderIn(await newVisitor(server).open(), SAMPLE_ORDER).stage, 'toSew');
});
