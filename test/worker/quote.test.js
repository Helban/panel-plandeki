import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { enquiryIn, newVisitor, openLink, quoteIn, startServer, storageOf } from './visitor.js';

const SCRIPT_TOTAL = { net: 475500, vat: 109365, gross: 584865 };

let server;
before(async () => { server = await startServer(); });
after(() => server.close());

const LAST_SAMPLE_NUMBER = 45;

/** Orders made by the test, without the sample ones. */
const ordersOf = async ({ shownCopy }) =>
  (await storageOf(server, shownCopy)).exec('SELECT * FROM orders WHERE quote_number > ?', LAST_SAMPLE_NUMBER);

const pricedEnquiry = async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  await visitor.correct('wiata-2', 'heightMm', 3000);
  return visitor;
};

const sentQuote = async () => {
  const visitor = await pricedEnquiry();
  const { number } = enquiryIn(await visitor.prepare('wiata'), 'wiata').quote;
  const { linkSecret } = quoteIn(await visitor.sendQuote(number), number);
  return { visitor, number, link: { copyId: visitor.shownCopy, secret: linkSecret } };
};

test('a quote keeps the price from the script and locks the lines it came from', async () => {
  const visitor = await pricedEnquiry();
  const prepared = await visitor.prepare('wiata');
  const { status, quote } = enquiryIn(prepared, 'wiata');
  assert.deepEqual([status, quote.status], ['quoted', 'draft']);
  assert.deepEqual(quoteIn(prepared, quote.number).total, SCRIPT_TOTAL);
  assert.deepEqual((await visitor.correct('wiata-1', 'quantity', 12)).answer, { error: 'lockedByQuote' });
  assert.deepEqual((await visitor.prepare('wiata')).answer, { error: 'lockedByQuote' });
  assert.equal(enquiryIn(await visitor.open(), 'wiata').lines[0].quantity, 6);
});

test('a later price in the catalogue does not reach a quote', async () => {
  const { visitor, number, link } = await sentQuote();
  const storage = await storageOf(server, visitor.shownCopy);
  await storage.exec('UPDATE catalogue_items SET price_net = price_net * 2');
  await storage.exec('UPDATE enquiry_lines SET quantity = 99');
  assert.deepEqual(quoteIn(await visitor.open(), number).total, SCRIPT_TOTAL);
  const { quote } = (await openLink(server, link).open()).answer;
  assert.deepEqual([quote.total, quote.lines[0].price.net, quote.lines[0].quantity], [SCRIPT_TOTAL, 396000, 6]);
});

test('an enquiry without a full price gets no quote', async () => {
  const visitor = newVisitor(server);
  assert.deepEqual((await visitor.prepare('wiata')).answer, { error: 'notPriced' });
  await visitor.read('wiata');
  assert.deepEqual((await visitor.prepare('wiata')).answer, { error: 'notPriced' });
  assert.equal((await visitor.open()).answer.quotes.at(-1).number, LAST_SAMPLE_NUMBER);
});

test('two clicks on "accept" at the same time make one order', async () => {
  const { visitor, number, link } = await sentQuote();
  const customer = openLink(server, link);
  const answers = await Promise.all([customer.accept(), customer.accept()]);
  assert.deepEqual(answers.map(({ status, answer }) => [status, answer.quote.status]), [[200, 'accepted'], [200, 'accepted']]);
  assert.deepEqual((await ordersOf(visitor)).map(({ quote_number: quoteNumber }) => quoteNumber), [number]);
});

test('the first answer counts', async () => {
  const { visitor, number, link } = await sentQuote();
  const customer = openLink(server, link);
  await customer.accept();
  assert.deepEqual((await customer.reject()).answer, { error: 'alreadyAnswered' });
  assert.equal((await customer.open()).answer.quote.status, 'accepted');
  assert.deepEqual((await visitor.withdraw(number)).answer, { error: 'quoteMovedOn' });
  assert.equal((await ordersOf(visitor)).length, 1);
});

test('a "yes" after a "no" makes no order', async () => {
  const { visitor, link } = await sentQuote();
  const customer = openLink(server, link);
  await customer.reject();
  assert.deepEqual((await customer.accept()).answer, { error: 'alreadyAnswered' });
  assert.deepEqual(await ordersOf(visitor), []);
});

test('repeating the answer does not keep the copy alive', async () => {
  const { visitor, link } = await sentQuote();
  const customer = openLink(server, link);
  await customer.accept();
  const storage = await storageOf(server, visitor.shownCopy);
  await storage.exec('UPDATE meta SET updated_at = updated_at - 1000');
  const [before] = await storage.exec('SELECT updated_at FROM meta');
  assert.equal((await customer.accept()).status, 200);
  assert.deepEqual(await storage.exec('SELECT updated_at FROM meta'), [before]);
});

test('a draft taken back leaves no trace, and its number is not given to another quote', async () => {
  const visitor = await pricedEnquiry();
  const { number } = enquiryIn(await visitor.prepare('wiata'), 'wiata').quote;
  const panel = await visitor.withdraw(number);
  assert.deepEqual([quoteIn(panel, number), enquiryIn(panel, 'wiata').quote, enquiryIn(panel, 'wiata').status], [undefined, null, 'read']);
  assert.equal(enquiryIn(await visitor.prepare('ogrodek'), 'ogrodek').quote.number, number + 1);
});

test('after "no" the enquiry can be corrected and quoted again', async () => {
  const { visitor, number, link } = await sentQuote();
  assert.equal((await openLink(server, link).reject()).answer.quote.status, 'rejected');
  assert.deepEqual(await ordersOf(visitor), []);
  await visitor.correct('wiata-1', 'quantity', 12);
  const next = enquiryIn(await visitor.prepare('wiata'), 'wiata').quote;
  assert.equal(next.number, number + 1);
  const panel = await visitor.open();
  assert.deepEqual([quoteIn(panel, number).total.net, quoteIn(panel, next.number).total.net], [475500, 871500]);
});

test('the link opens one quote and nothing of the panel', async () => {
  const { visitor, link } = await sentQuote();
  const { status, answer, setCookie } = await openLink(server, link).open();
  assert.deepEqual([status, answer.isOwner, setCookie], [200, false, null]);
  assert.deepEqual(Object.keys(answer.quote).toSorted(), ['answeredAt', 'customer', 'lines', 'number', 'sentAt', 'status', 'total']);
  assert.ok(!JSON.stringify(answer).includes(link.secret));

  const thief = newVisitor(server);
  thief.cookie = `__Host-panel=${link.copyId}.${link.secret}`;
  assert.equal((await thief.open()).status, 410);
  assert.equal((await thief.prepare('ogrodek')).status, 410);
  assert.equal(enquiryIn(await visitor.open(), 'ogrodek').status, 'read');
});

test('a wrong secret is refused, and so is the secret of the panel', async () => {
  const { visitor, number, link } = await sentQuote();
  const panelSecret = visitor.cookie.split('.')[1];
  for (const secret of ['0'.repeat(64), panelSecret, 'short', '']) {
    const customer = openLink(server, { ...link, secret });
    for (const attempt of [customer.open, customer.accept, customer.reject]) {
      assert.deepEqual(await attempt(), { status: 410, answer: { error: 'deadLink' }, setCookie: null }, secret);
    }
  }
  assert.equal(quoteIn(await visitor.open(), number).status, 'sent');
});

test('only the owner of the same copy is told about the panel', async () => {
  const { visitor, link } = await sentQuote();
  const stranger = await sentQuote();
  assert.equal((await openLink(server, { ...link, cookie: visitor.cookie }).open()).answer.isOwner, true);
  assert.equal((await openLink(server, { ...link, cookie: stranger.visitor.cookie }).open()).answer.isOwner, false);
  const forged = `__Host-panel=${link.copyId}.${'0'.repeat(64)}`;
  assert.equal((await openLink(server, { ...link, cookie: forged }).open()).answer.isOwner, false);
});

test('a quote not sent yet and a withdrawn one have no working link', async () => {
  const { visitor, number, link } = await sentQuote();
  assert.equal(quoteIn(await visitor.withdraw(number), number).linkSecret, null);
  assert.equal((await openLink(server, link).open()).status, 410);
  assert.equal((await openLink(server, link).accept()).status, 410);
  assert.deepEqual((await visitor.sendQuote(number)).answer, { error: 'quoteMovedOn' });
  assert.equal(enquiryIn(await visitor.open(), 'wiata').status, 'read');

  const { quote } = enquiryIn(await visitor.prepare('wiata'), 'wiata');
  assert.equal(quoteIn(await visitor.open(), quote.number).linkSecret, null);
  assert.equal((await openLink(server, { ...link, secret: 'null' }).open()).status, 410);
  assert.deepEqual(await ordersOf(visitor), []);
});

test('an old link does not bring a deleted copy back', async () => {
  const { visitor, link } = await sentQuote();
  await visitor.send('POST', '/api/start-over');
  assert.equal((await openLink(server, link).open()).status, 410);
  assert.equal((await openLink(server, link).accept()).status, 410);
  assert.deepEqual(await (await storageOf(server, link.copyId)).exec("SELECT name FROM sqlite_master WHERE name = 'meta'"), []);
});

test('an answer sent from another site is refused', async () => {
  const { visitor, number, link } = await sentQuote();
  assert.equal((await openLink(server, link).accept({ Origin: 'https://elsewhere.test' })).status, 403);
  assert.equal(quoteIn(await visitor.open(), number).status, 'sent');
});
