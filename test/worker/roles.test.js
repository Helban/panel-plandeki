import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { enquiryIn, newVisitor, openLink, orderIn, ORIGIN, quoteIn, startServer, storageOf } from './visitor.js';

const WAITING_SAMPLE = 45;
const SAMPLE_ORDER = 44;
// See src/copy/visitor-copy.js.
const MAX_EVENTS = 350;
const NOT_YOUR_ROLE = { status: 403, answer: { error: 'notYourRole' } };

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

/** Twelve pieces instead of six: 8 715,00 zł net. */
const bigQuote = async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  await visitor.correct('wiata-1', 'quantity', 12);
  await visitor.correct('wiata-2', 'heightMm', 3000);
  const prepared = await visitor.prepare('wiata');
  return { visitor, prepared, number: enquiryIn(prepared, 'wiata').quote.number };
};

const outcome = ({ status, answer }) => ({ status, answer });

test('twelve pieces make a quote that waits for the owner, and nobody else can let it out', async () => {
  const { visitor, prepared, number } = await bigQuote();
  const { status, total, linkSecret } = quoteIn(prepared, number);
  assert.deepEqual([status, total.net, linkSecret], ['waiting', 871500, null]);
  assert.deepEqual(outcome(await visitor.approve(number)), NOT_YOUR_ROLE);
  assert.deepEqual(outcome(await visitor.sendQuote(number)), { status: 422, answer: { error: 'needsApproval' } });
  await visitor.as('crew');
  assert.deepEqual(outcome(await visitor.approve(number)), NOT_YOUR_ROLE);
  await visitor.as('office');
  assert.equal(quoteIn(await visitor.open(), number).status, 'waiting');

  await visitor.as('owner');
  assert.equal((await visitor.sendQuote(number)).answer.error, 'needsApproval');
  const approved = quoteIn(await visitor.approve(number), number);
  assert.deepEqual([approved.status, typeof approved.approvedAt], ['draft', 'number']);
  await visitor.as('office');
  assert.equal(quoteIn(await visitor.sendQuote(number), number).status, 'sent');
});

test('the customer cannot accept a quote that waits, not even with a secret of its own', async () => {
  const { visitor, number } = await bigQuote();
  const secret = 'a'.repeat(64);
  const customer = openLink(server, { copyId: visitor.shownCopy, secret });
  assert.equal((await customer.accept()).status, 410);
  const storage = await storageOf(server, visitor.shownCopy);
  await storage.exec('UPDATE quotes SET link_secret = ? WHERE number = ?', secret, number);
  assert.deepEqual([(await customer.accept()).status, (await customer.reject()).status], [422, 422]);
  assert.deepEqual(await storage.exec('SELECT * FROM orders WHERE quote_number = ?', number), []);
  assert.equal(quoteIn(await visitor.open(), number).status, 'waiting');
});

test('a quote for exactly the limit goes out without the owner, one grosz more does not', async () => {
  const statusFor = async (materialNet) => {
    const visitor = newVisitor(server);
    await visitor.correct('naczepa-1', 'widthMm', 1000);
    await visitor.correct('naczepa-1', 'heightMm', 1000);
    await (await storageOf(server, visitor.shownCopy)).exec("UPDATE catalogue_items SET price_net = ? WHERE code = 'PL-650'", materialNet);
    const prepared = await visitor.prepare('naczepa');
    const { number } = enquiryIn(prepared, 'naczepa').quote;
    return [quoteIn(prepared, number).total.net, quoteIn(prepared, number).status];
  };
  assert.deepEqual(await statusFor(500_000), [500_000, 'draft']);
  assert.deepEqual(await statusFor(500_001), [500_001, 'waiting']);
});

test('a big quote the owner prepares needs nobody else, one sent back can be corrected', async () => {
  const visitor = newVisitor(server);
  await visitor.as('owner');
  const returned = await visitor.withdraw(WAITING_SAMPLE);
  assert.deepEqual([quoteIn(returned, WAITING_SAMPLE), enquiryIn(returned, 'rampa').status], [undefined, 'read']);
  const own = await visitor.prepare('rampa');
  assert.equal(quoteIn(own, WAITING_SAMPLE + 1).status, 'draft');
  const { bell } = (await visitor.as('office')).answer;
  assert.deepEqual(bell.items.filter(({ actor }) => actor === 'owner').map(({ kind }) => kind), ['quoteReturned']);
});

test('the crew gets orders without a single price, whatever the Worker answers', async () => {
  const visitor = newVisitor(server);
  await visitor.move(SAMPLE_ORDER, 'inSewing');
  const storage = await storageOf(server, visitor.shownCopy);
  // Amounts nothing else in the answer can be mistaken for: a width of 12 000 mm looks like the price of an installation.
  await storage.exec('UPDATE quotes SET net = 777001, vat = 777002, gross = 777003');
  await storage.exec('UPDATE quote_lines SET price_net = 777004, material_net = 777005, installation_net = 777006 * (installation_net > 0)');
  await storage.exec('UPDATE catalogue_items SET price_net = 777007');
  const rawAnswer = async (path, options = {}) => {
    const reply = await server.fetch(`${ORIGIN}${path}`, { ...options, headers: { Origin: ORIGIN, Cookie: visitor.cookie } });
    return reply.text();
  };
  assert.match(await rawAnswer('/api/panel'), /77700[1-7]/);

  await visitor.as('crew');
  const answers = [
    await rawAnswer('/api/panel'),
    await rawAnswer(`/api/orders/${SAMPLE_ORDER}/stage`, { method: 'POST', body: '{"stage":"ready"}' }),
    await rawAnswer('/api/bell', { method: 'POST', body: `{"upTo":${Date.now()}}` }),
    await rawAnswer('/api/role', { method: 'POST', body: '{"role":"crew"}' }),
    await rawAnswer('/api/enquiries/ogrodek/quote', { method: 'POST' }),
  ];
  for (const answer of answers) {
    assert.doesNotMatch(answer, /7770|price|cen[ay]|net"|vat|gross|total|quotes"|enquiries"|catalogue|secret/i);
  }
  const { answer: panel } = await visitor.open();
  assert.deepEqual(Object.keys(panel).toSorted(), ['bell', 'copy', 'orders', 'role']);
  const { stage, address, lines, hasInstallation } = panel.orders.find(({ number }) => number === SAMPLE_ORDER);
  assert.deepEqual([stage, address, hasInstallation, lines[0].quantity, lines[0].isInstalled], ['ready', 'Rynek Zmyślony 4, 00-000 Zmyślin', true, 2, true]);
  assert.equal(panel.orders.find(({ number }) => number === 42).lines[0].isInstalled, false);
});

test('the crew moves orders and nothing more', async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  await visitor.as('crew');
  const attempts = {
    read: visitor.read('ogrodek'),
    submit: visitor.submit({ message: 'Prosimy o 2 plandeki', byHand: true }),
    submitLive: visitor.submit({ message: 'Prosimy o 3 plandeki' }),
    addLine: visitor.addLine('ogrodek'),
    removeLine: visitor.removeLine('ogrodek-1'),
    match: visitor.match('ogrodek-1', 'PL-PRZ'),
    correct: visitor.correct('ogrodek-1', 'quantity', 9),
    prepare: visitor.prepare('ogrodek'),
    approve: visitor.approve(WAITING_SAMPLE),
    sendQuote: visitor.sendQuote(WAITING_SAMPLE),
    withdraw: visitor.withdraw(WAITING_SAMPLE),
    setDay: visitor.setDay(SAMPLE_ORDER, ''),
  };
  for (const [name, attempt] of Object.entries(attempts)) {
    // Without a stand-in for Turnstile the live one ends in an empty form, which the crew may not have either.
    assert.deepEqual(outcome(await attempt), NOT_YOUR_ROLE, name);
  }
  assert.equal((await visitor.move(SAMPLE_ORDER, 'done')).status, 200);
  const panel = await visitor.as('office');
  assert.deepEqual([orderIn(panel, SAMPLE_ORDER).stage, enquiryIn(panel, 'ogrodek').lines[0].quantity], ['done', 2]);
});

test('a role is one of ours, stays after a refresh and belongs to one copy', async () => {
  const visitor = newVisitor(server);
  assert.equal((await visitor.open()).answer.role, 'office');
  for (const role of ['customer', 'admin', '', null, 'toString']) assert.equal((await visitor.as(role)).status, 422, String(role));
  assert.equal(visitor.cookie, null);
  await visitor.as('crew');
  assert.equal((await visitor.open()).answer.role, 'crew');
  assert.equal((await newVisitor(server).open()).answer.role, 'office');
  assert.equal((await visitor.send('POST', '/api/start-over')).answer.role, 'office');
});

test('the bell counts what others did since the role last looked', async () => {
  const visitor = newVisitor(server);
  assert.deepEqual((await visitor.open()).answer.bell.items[0].kind, 'enquiryReceived');
  const owner = (await visitor.as('owner')).answer.bell;
  assert.deepEqual([owner.unread, owner.items[0].kind, owner.items[0].quoteNumber], [1, 'quoteWaiting', WAITING_SAMPLE]);
  assert.equal((await visitor.markSeen(owner.items[0].at)).answer.bell.unread, 0);
  await visitor.move(SAMPLE_ORDER, 'ready');
  assert.equal((await visitor.open()).answer.bell.unread, 0, 'what I did myself is no news to me');

  const crew = (await visitor.as('crew')).answer.bell;
  assert.deepEqual([crew.unread, crew.items[0].kind, crew.items[0].orderNumber], [1, 'stageMoved', SAMPLE_ORDER]);
  await visitor.move(SAMPLE_ORDER, 'done');
  assert.equal((await visitor.as('owner')).answer.bell.unread, 1);
  assert.equal((await visitor.as('office')).answer.bell.unread, 3, 'the new message and two moves');
});

test('news that came after the person looked stays news, and looking twice writes nothing', async () => {
  const visitor = newVisitor(server);
  const [latest] = (await visitor.as('owner')).answer.bell.items;
  await visitor.as('crew');
  await visitor.move(SAMPLE_ORDER, 'ready');
  await visitor.as('owner');
  assert.equal((await visitor.markSeen(latest.at)).answer.bell.unread, 2);
  assert.equal((await visitor.markSeen(Date.now() + 1000)).answer.bell.unread, 0);
  const storage = await storageOf(server, visitor.shownCopy);
  await storage.exec('UPDATE meta SET updated_at = updated_at - 1000');
  const [before] = await storage.exec('SELECT updated_at FROM meta');
  await visitor.markSeen(Date.now() + 2000);
  assert.deepEqual(await storage.exec('SELECT updated_at FROM meta'), [before]);
});

test('switching roles without end wears the copy out like any other change', async () => {
  const visitor = newVisitor(server);
  await visitor.as('crew');
  await (await storageOf(server, visitor.shownCopy)).exec('UPDATE meta SET role_switches = ? - (SELECT MAX(id) FROM events)', MAX_EVENTS - 2);
  assert.deepEqual([(await visitor.as('office')).status, (await visitor.as('crew')).status], [200, 200]);
  assert.deepEqual((await visitor.as('office')).answer, { error: 'tooManyChanges' });
  assert.equal((await visitor.markSeen(Date.now())).status, 200);
});

test('a tab still showing the office cannot act with the rights of the owner', async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  await visitor.correct('wiata-1', 'quantity', 12);
  await visitor.correct('wiata-2', 'heightMm', 3000);
  await visitor.as('owner');
  const before = (await visitor.open()).answer;
  visitor.shownRole = 'office';
  for (const attempt of [visitor.prepare('wiata'), visitor.markSeen(Date.now()), visitor.move(SAMPLE_ORDER, 'done')]) {
    assert.deepEqual(outcome(await attempt), { status: 422, answer: { error: 'roleChanged' } });
  }
  assert.deepEqual((await visitor.open()).answer, before);
  visitor.shownRole = 'office';
  assert.equal((await visitor.as('crew')).status, 200, 'the switch itself works from any tab');
});

test('going through the news step by step writes once, not once for every step', async () => {
  const visitor = newVisitor(server);
  await visitor.as('crew');
  for (const stage of ['inSewing', 'ready', 'done']) await visitor.move(SAMPLE_ORDER, stage);
  const { items } = (await visitor.as('office')).answer.bell;
  const seenAt = async () => (await (await storageOf(server, visitor.shownCopy)).exec("SELECT seen_at FROM bells WHERE role = 'office'"))[0].seen_at;
  const before = await seenAt();
  for (const { at } of items.slice(1).toReversed()) if (at < items[0].at) await visitor.markSeen(at);
  assert.equal(await seenAt(), before);
  await visitor.markSeen(items[0].at);
  assert.equal(await seenAt(), items[0].at);
});

test('a quote that waits for nobody any more leaves the bell of the owner', async () => {
  const waitingFor = ({ answer }) => answer.bell.items.filter(({ kind }) => kind === 'quoteWaiting').length;
  const visitor = newVisitor(server);
  await visitor.withdraw(WAITING_SAMPLE);
  assert.equal(waitingFor(await visitor.as('owner')), 0);
  const other = newVisitor(server);
  assert.equal(waitingFor(await other.as('owner')), 1);
  assert.equal(waitingFor(await other.approve(WAITING_SAMPLE)), 0);
});
