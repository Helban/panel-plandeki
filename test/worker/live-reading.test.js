import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { SAMPLE_MESSAGES } from '../../src/domain/sample-messages.js';
import { modelReply, readingOf, startStandIns, tarpaulin } from './stand-ins.js';
import { enquiryIn, newVisitor, orderIn, startServer, storageOf } from './visitor.js';

const TWELVE = SAMPLE_MESSAGES.wiata.replace('6 sztuk', '12 sztuk');

let standIns;
let server;
let usualReplies;
before(async () => {
  standIns = await startStandIns();
  usualReplies = { ...standIns.replies };
  server = await startServer({ services: standIns.services, limits: { readingsPerAddress: 1000, readingsPerDay: 1000 } });
});
after(async () => {
  await server.close();
  standIns.close();
});
beforeEach(() => { standIns.calls.anthropic.length = 0; });
afterEach(() => { Object.assign(standIns.replies, usualReplies); });

const newest = ({ answer }) => answer.enquiries[0];

test('a sample with another number is read live, and the first enquiry stays as it was', async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  const added = newest(await visitor.submit({ message: TWELVE, basedOn: 'wiata' }));
  assert.deepEqual([added.id, added.readingOrigin, added.status, added.subject], ['nowe-1', 'live', 'read', 'Plandeki na wiatę (kopia)']);
  assert.equal(added.customer.name, 'Skład Drewna Siedem Sęków');
  assert.deepEqual([added.lines[0].quantity, added.total.net], [12, 12 * 12 * 4500 + 12 * 12000]);

  const [{ body, headers }] = standIns.calls.anthropic;
  assert.ok(body.messages[0].content.includes(TWELVE));
  assert.equal(body.model, 'claude-sonnet-5-6');
  assert.ok(Object.values(headers).some((header) => String(header).includes('test')));
  assert.equal(enquiryIn(await visitor.open(), 'wiata').lines[0].quantity, 6);
});

test('a sample nobody changed is answered from the stored reading, without a call and without a check', async () => {
  const added = newest(await newVisitor(server).submit({ message: SAMPLE_MESSAGES.wiata, basedOn: 'wiata', token: null }));
  assert.deepEqual([added.readingOrigin, added.lines.length], ['stored', 2]);
  assert.equal(standIns.calls.anthropic.length, 0);
});

test('without a passed check nothing is read, saved or created', async () => {
  for (const token of [null, '', 'robot', 7]) {
    const visitor = newVisitor(server);
    const { status, answer } = await visitor.submit({ message: TWELVE, token });
    assert.deepEqual([status, answer, visitor.cookie], [403, { error: 'notVerified' }, null]);
  }
  assert.equal(standIns.calls.anthropic.length, 0);
});

const FAILURES = {
  'the model is overloaded': { anthropic: () => ({ status: 529, body: { type: 'error', error: { type: 'overloaded_error', message: 'x' } } }) },
  'the key is refused': { anthropic: () => ({ status: 401, body: { type: 'error', error: { type: 'authentication_error', message: 'x' } } }) },
  'the spend limit is reached': { anthropic: () => ({ status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'x' } } }) },
  'the model refuses': { anthropic: () => modelReply(readingOf([]), { stopReason: 'refusal' }) },
  'the answer never matched the schema': { anthropic: () => modelReply({ items: 'x' }, { stopReason: 'schema_enforcement_failed' }) },
  'the answer has an item in another shape': { anthropic: () => modelReply(readingOf([{ ...tarpaulin, eyeletUnit: 7 }])) },
  'the answer is empty': { anthropic: () => ({ body: {} }) },
  'the model never answers': { anthropic: () => new Promise(() => {}) },
  'Turnstile never answers': { turnstile: () => new Promise(() => {}) },
  'the answer is not a reading': { anthropic: () => modelReply({ items: 'x' }) },
  'Turnstile is down': { turnstile: () => ({ status: 500, body: { success: false, 'error-codes': ['internal-error'] } }) },
};

for (const [failure, replies] of Object.entries(FAILURES)) {
  test(`when ${failure}, the message stays with an empty form and the way goes on to a price`, async () => {
    Object.assign(standIns.replies, replies);
    const visitor = newVisitor(server);
    const added = newest(await visitor.submit({ message: TWELVE, basedOn: 'wiata' }));
    assert.deepEqual([added.readingOrigin, added.readingProblem, added.body], ['manual', 'unavailable', TWELVE]);
    assert.deepEqual(added.lines.map(({ issues }) => issues.map(({ kind }) => kind)), [Array(4).fill('toFillIn')]);
    assert.ok(standIns.calls.anthropic.length <= 1, 'a failed call is not repeated');

    for (const [field, value] of [['quantity', 2], ['widthMm', 3000], ['heightMm', 2000]]) await visitor.correct('nowe-1-1', field, value);
    const priced = newest(await visitor.correct('nowe-1-1', 'installation', false));
    assert.equal(priced.total.net, 2 * 6 * 4500);
  });
}

test('an answer cut at the limit of tokens is not shown, whatever is in it', async () => {
  standIns.replies.anthropic = () => modelReply(readingOf([tarpaulin]), { stopReason: 'max_tokens' });
  const added = newest(await newVisitor(server).submit({ message: TWELVE }));
  assert.deepEqual([added.readingProblem, added.lines[0].quantity], ['tooLong', null]);
});

test('typing by hand asks neither service', async () => {
  const asked = standIns.calls.turnstile.length;
  const added = newest(await newVisitor(server).submit({ message: 'Dwie plandeki', byHand: true, token: null }));
  assert.deepEqual([added.readingOrigin, added.readingProblem, added.lines.length], ['manual', null, 1]);
  assert.deepEqual([standIns.calls.turnstile.length, standIns.calls.anthropic.length], [asked, 0]);
});

test('an empty or a too long message is refused before anything else', async () => {
  const visitor = newVisitor(server);
  for (const [message, error] of [['  \n', 'emptyMessage'], ['x'.repeat(6001), 'messageTooLong'], [7, 'badRequest'], [undefined, 'badRequest']]) {
    const { status, answer } = await visitor.submit({ message });
    assert.deepEqual([status, answer], [422, { error }]);
  }
  assert.equal(visitor.cookie, null);
  assert.equal((await visitor.submit({ message: 'ż'.repeat(6000), byHand: true })).status, 200);
});

test('things from another trade stay on the list, are matched or removed, and only then have a price', async () => {
  const screws = { ...tarpaulin, name: 'Śruba M8 × 40', catalogueCode: 'BRAK', quantity: 200, width: null, height: null, color: '', eyeletSpacing: null, installation: null };
  const wire = { ...screws, name: 'Drut', quantity: 25, quantityUnit: 'kg' };
  standIns.replies.anthropic = () => modelReply(readingOf([screws, wire], { customer: { company: 'Warsztat Zmyślony', person: 'Jan', email: 'jan@example.com', phone: '', taxId: '' }, address: 'Zmyślin 1' }));
  const visitor = newVisitor(server);
  const added = newest(await visitor.submit({ message: 'Śruby 200 szt. i 25 kg drutu', basedOn: 'wiata' }));
  assert.deepEqual([added.customer.name, added.customer.person, added.subject, added.total], ['Warsztat Zmyślony', 'Jan', 'Plandeki', null]);
  assert.deepEqual(added.lines.map(({ item, quantity, quantityUnit }) => [item, quantity, quantityUnit]), [[null, 200, ''], [null, 25, 'kg']]);

  const matched = newest(await visitor.match('nowe-1-2', 'PL-650')).lines[1];
  assert.deepEqual([matched.quantity, matched.issues[0]], [null, { kind: 'unusable', field: 'quantity', blocking: true, stated: '25 kg' }]);
  assert.equal((await visitor.match('nowe-1-2', 'MONTAZ')).status, 422);
  await visitor.removeLine('nowe-1-1');
  for (const [field, value] of [['quantity', 1], ['widthMm', 1000], ['heightMm', 1000], ['installation', true]]) await visitor.correct('nowe-1-2', field, value);
  const { quote, total } = newest(await visitor.prepare('nowe-1'));
  assert.equal(total.net, 4500 + 12000);
  assert.equal((await visitor.removeLine('nowe-1-2')).answer.error, 'lockedByQuote');
  assert.equal((await visitor.addLine('nowe-1')).answer.error, 'lockedByQuote');
  assert.equal((await visitor.match('nowe-1-2', 'PL-PRZ')).answer.error, 'lockedByQuote');

  const sent = await visitor.sendQuote(quote.number);
  const { linkSecret } = sent.answer.quotes.find(({ number }) => number === quote.number);
  await visitor.send('POST', '/api/customer-quote/accept', { headers: { Authorization: `Bearer ${visitor.shownCopy}.${linkSecret}` } });
  visitor.shownCopy = sent.answer.copy;
  assert.equal(orderIn(await visitor.open(), quote.number).address, 'Zmyślin 1');
});

test('an amount too big for a line is asked for again once the thing is matched', async () => {
  const leaflets = { ...tarpaulin, name: 'Ulotka', catalogueCode: 'BRAK', quantity: 25_000 };
  standIns.replies.anthropic = () => modelReply(readingOf([leaflets]));
  const visitor = newVisitor(server);
  assert.equal(newest(await visitor.submit({ message: '25000 ulotek' })).lines[0].quantity, 25_000);
  assert.equal(newest(await visitor.match('nowe-1-1', 'PL-650')).lines[0].quantity, null);
});

test('an outage does not use up the readings of the copy', async () => {
  const visitor = newVisitor(server);
  standIns.replies.anthropic = () => ({ status: 529, body: { type: 'error', error: { type: 'overloaded_error', message: 'x' } } });
  await visitor.submit({ message: TWELVE });
  const { answer: { copy } } = await visitor.open();
  const storage = await storageOf(server, copy);
  assert.deepEqual(await storage.exec('SELECT live_readings FROM meta'), [{ live_readings: 0 }]);
  Object.assign(standIns.replies, usualReplies);
  await visitor.submit({ message: TWELVE });
  assert.deepEqual(await storage.exec('SELECT live_readings FROM meta'), [{ live_readings: 1 }]);
});

test('a sender we know by e-mail or tax id is not added twice', async () => {
  const visitor = newVisitor(server);
  const from = (customer) => { standIns.replies.anthropic = () => modelReply(readingOf([tarpaulin], { customer: { company: 'X', person: '', email: '', phone: '', taxId: '', ...customer } })); };
  from({ email: 'Dyspozytor.TrzyOsie@example.com' });
  assert.equal(newest(await visitor.submit({ message: 'pierwsza' })).customer.id, 'trzy-osie');
  from({ taxId: '000-000-00-04' });
  assert.equal(newest(await visitor.submit({ message: 'druga' })).customer.id, 'siedem-stogow');
  from({});
  assert.equal(newest(await visitor.submit({ message: 'trzecia' })).customer.id, 'klient-3');
  // Two senders without an e-mail and a tax id have nothing in common.
  assert.equal(newest(await visitor.submit({ message: 'czwarta' })).customer.id, 'klient-4');
});

test('a line added by hand never takes the place of a removed one', async () => {
  const visitor = newVisitor(server);
  await visitor.submit({ message: TWELVE });
  await visitor.addLine('nowe-1');
  await visitor.removeLine('nowe-1-2');
  await visitor.removeLine('nowe-1-1');
  const { lines } = newest(await visitor.addLine('nowe-1'));
  assert.deepEqual(lines.map(({ id, issues }) => [id, issues[0].kind]), [['nowe-1-3', 'toFillIn']]);
});

test('a copy takes 30 own enquiries, and the next one is not paid for', async () => {
  const visitor = newVisitor(server);
  for (let index = 0; index < 30; index++) await visitor.submit({ message: `Zapytanie ${index}`, byHand: true });
  assert.deepEqual((await visitor.submit({ message: TWELVE })).answer, { error: 'tooManyEnquiries' });
  assert.equal(standIns.calls.anthropic.length, 0);
});

test('an enquiry takes 40 lines, and a copy only so many changes', async () => {
  const visitor = newVisitor(server);
  await visitor.submit({ message: 'Zapytanie', byHand: true });
  for (let line = 1; line < 40; line++) await visitor.addLine('nowe-1');
  assert.deepEqual((await visitor.addLine('nowe-1')).answer, { error: 'tooManyLines' });

  let refused = null;
  for (let change = 0; change < 400 && !refused; change++) {
    const { status, answer } = await visitor.correct('nowe-1-1', 'quantity', 1 + (change % 2));
    if (status !== 200) refused = answer;
  }
  assert.deepEqual(refused, { error: 'tooManyChanges' });
  assert.equal((await visitor.open()).status, 200);
});

test('a giant request is refused before it is read', async () => {
  const { status, answer } = await newVisitor(server).submit({ message: 'x'.repeat(31_000), token: 'human' });
  assert.deepEqual([status, answer], [413, { error: 'badRequest' }]);
});

test('nothing is read, and nothing paid for, on behalf of the crew', async () => {
  const visitor = newVisitor(server);
  await visitor.as('crew');
  assert.deepEqual((await visitor.submit({ message: TWELVE })).answer, { error: 'notYourRole' });
  assert.equal(standIns.calls.anthropic.length, 0);
});

test('a paid reading is kept when the role is switched in another tab before it comes back', async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  const storage = await storageOf(server, visitor.shownCopy);
  standIns.replies.anthropic = async () => {
    await storage.exec("UPDATE meta SET role = 'owner'");
    return usualReplies.anthropic();
  };
  const { status, answer } = await visitor.submit({ message: TWELVE });
  assert.deepEqual([status, answer.role, answer.enquiries[0].readingOrigin], [200, 'owner', 'live']);
});
