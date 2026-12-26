import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { pagesOf } from '../../scripts/pdf-text.js';
import { SAMPLE_MESSAGES } from '../../src/editions/en/messages.js';
import { modelReply, readingOf, startStandIns } from './stand-ins.js';
import { enquiryIn, newVisitor, openLink, orderIn, startServer, statusOf } from './visitor.js';

const cover = {
  sourceText: '16 covers 5 x 2 m', name: 'Cover', catalogueCode: 'TARP-650', quantity: 16, quantityUnit: 'pcs', width: 16, widthUnit: 'ft', widthInches: 6,
  height: 2, heightUnit: 'm', heightInches: null, color: 'navy', eyeletSpacing: 50, eyeletUnit: 'cm', conflict: '', installation: true,
};
const SIXTEEN = SAMPLE_MESSAGES['winter-covers'].replace('8 covers', '16 covers');

let standIns;
let server;
let usualReplies;
before(async () => {
  standIns = await startStandIns();
  usualReplies = { ...standIns.replies };
  server = await startServer({ services: standIns.services });
});
after(async () => {
  await server.close();
  standIns.close();
});
afterEach(() => { Object.assign(standIns.replies, usualReplies); });

const newEnglishVisitor = () => newVisitor(server, { language: 'en' });

/** The first enquiry read, completed, quoted and sent: 2,061.00 net. */
const sentQuote = async (visitor) => {
  await visitor.read('winter-covers');
  await visitor.correct('winter-covers-2', 'heightMm', 3000);
  const { number } = enquiryIn(await visitor.prepare('winter-covers'), 'winter-covers').quote;
  const { answer } = await visitor.sendQuote(number);
  return { number, link: { copyId: answer.copy, secret: answer.quotes.at(-1).linkSecret } };
};

test('the English panel has its own company: customers, prices in pence and the British tax', async () => {
  const visitor = newEnglishVisitor();
  const looked = (await visitor.open()).answer;
  assert.equal(looked.copy, null);
  assert.equal(looked.enquiries[0].customer.name, 'Crooked Mast Boatyard');
  await visitor.read('winter-covers');
  const { total } = enquiryIn(await visitor.correct('winter-covers-2', 'heightMm', 3000), 'winter-covers');
  assert.deepEqual(total, { net: 206_100, vat: 41_220, gross: 247_320 });
  assert.doesNotMatch(JSON.stringify((await visitor.open()).answer), /[ąćęłńóśźż]|siedem|plandek/i);
});

test('a copy of each language lives beside the other, and the browser keeps both', async () => {
  const [polish, english] = [newVisitor(server), newEnglishVisitor()];
  await polish.read('wiata');
  await english.read('winter-covers');
  assert.match(english.cookie, /^__Host-panel-en=/);
  // One browser with both cookies: each page opens its own copy, and starting again on one leaves the other.
  const both = `${polish.cookie}; ${english.cookie}`;
  Object.assign(polish, { cookie: both });
  Object.assign(english, { cookie: both });
  assert.equal(statusOf(await polish.open(), 'wiata'), 'read');
  assert.equal(statusOf(await english.open(), 'winter-covers'), 'read');
  await english.send('POST', '/api/start-over');
  polish.cookie = both;
  assert.equal(statusOf(await polish.open(), 'wiata'), 'read');
});

test('a language we do not have gets the first one', async () => {
  for (const language of ['de', 'constructor', '']) {
    assert.equal((await newVisitor(server).send('GET', '/api/panel', { headers: { 'X-Panel-Language': language } })).answer.enquiries[0].id, 'wiata', language);
  }
});

test('a changed English message is read by the English instructions, in feet and inches too', async () => {
  standIns.replies.anthropic = () => modelReply(readingOf([cover], { subject: 'Covers' }));
  standIns.calls.anthropic.length = 0;
  const visitor = newEnglishVisitor();
  const [added] = (await visitor.submit({ message: SIXTEEN, basedOn: 'winter-covers' })).answer.enquiries;
  assert.deepEqual([added.id, added.readingOrigin, added.subject], ['new-1', 'live', 'Winter covers for boats (copy)']);
  assert.deepEqual([added.lines[0].widthMm, added.lines[0].heightMm], [5029, 2000]);
  const [{ body }] = standIns.calls.anthropic;
  assert.match(body.system, /Gustwick Covers/);
  assert.deepEqual(body.output_config.format.schema.properties.items.items.properties.widthUnit.enum, ['mm', 'cm', 'm', 'in', 'ft', 'OTHER', 'NONE']);
});

test('an untouched English sample is answered from its stored reading, a Polish one is not one of them', async () => {
  standIns.calls.anthropic.length = 0;
  const untouched = await newEnglishVisitor().submit({ message: SAMPLE_MESSAGES['winter-covers'], token: null });
  assert.equal(untouched.answer.enquiries[0].readingOrigin, 'stored');
  assert.equal((await newVisitor(server).submit({ message: SAMPLE_MESSAGES['winter-covers'], token: null })).status, 403);
  assert.equal(standIns.calls.anthropic.length, 0);
});

test('a line typed by hand and a new customer get English names', async () => {
  const visitor = newEnglishVisitor();
  const [added] = (await visitor.submit({ message: '', byHand: true, hasDocument: true })).answer.enquiries;
  assert.deepEqual([added.id, added.subject, added.customer.id, added.lines[0].catalogueCode], ['new-1', 'Enquiry from a PDF', 'customer-1', 'TARP-650']);
  assert.equal((await visitor.match(added.lines[0].id, 'TARP-CLEAR')).status, 200);
  assert.equal((await visitor.match(added.lines[0].id, 'PL-650')).status, 422);
});

test('only a quote above 2,500.00 net waits for the owner', async () => {
  const visitor = newEnglishVisitor();
  await visitor.correct('flatbed-cover-1', 'quantity', 1);
  const statusFor = async (pieces, widthMm) => {
    await visitor.correct('flatbed-cover-1', 'quantity', pieces);
    await visitor.correct('flatbed-cover-1', 'widthMm', widthMm);
    await visitor.correct('flatbed-cover-1', 'heightMm', 10_000);
    const { total, quote } = enquiryIn(await visitor.prepare('flatbed-cover'), 'flatbed-cover');
    await visitor.withdraw(quote.number);
    return [total.net, quote.status];
  };
  assert.deepEqual(await statusFor(10, 1388), [249_840, 'draft']);
  assert.deepEqual(await statusFor(10, 1389), [250_020, 'waiting']);
});

test('the link opens the quote in the language of the copy, whatever the page asks in', async () => {
  const visitor = newEnglishVisitor();
  const { number, link } = await sentQuote(visitor);
  for (const headers of [{}, { 'X-Panel-Language': 'pl' }]) {
    const { answer } = await openLink(server, { ...link }).accept(headers);
    assert.deepEqual([answer.language, answer.quote.number, answer.quote.customer.name], ['en', number, 'Crooked Mast Boatyard']);
  }
  assert.equal(orderIn(await visitor.open(), number).stage, 'toSew');
  const polish = newVisitor(server);
  await polish.prepare('ogrodek');
  const { answer: sent } = await polish.sendQuote(46);
  const { answer } = await openLink(server, { copyId: sent.copy, secret: sent.quotes.at(-1).linkSecret }).open();
  assert.equal(answer.language, 'pl');
});

test('the demo bar is for the owner of the English copy only', async () => {
  const visitor = newEnglishVisitor();
  const { link } = await sentQuote(visitor);
  const isOwner = async (cookie, language) => (await openLink(server, { ...link, cookie }).accept({ 'X-Panel-Language': language })).answer.isOwner;
  assert.equal(await isOwner(visitor.cookie, 'en'), true);
  assert.equal(await isOwner(undefined, 'en'), false);
});

test('the PDF file of an English quote is in English, in our own font, on every page', async () => {
  const { number, link } = await sentQuote(newEnglishVisitor());
  // A page in Polish asks for it: the language still comes from the copy.
  const { status, answer } = await openLink(server, link).file({ 'X-Panel-Language': 'pl' });
  assert.equal(status, 200);
  const [page, ...others] = await pagesOf(answer);
  assert.deepEqual(others, []);
  const words = ['Gustwick Covers', `Quote no. ${number}`, 'Crooked Mast Boatyard', '£2,061.00', 'VAT 20%', '£412.20', '£2,473.20', '8 pcs', 'Sample document, made-up company.'];
  for (const expected of words) assert.ok(page.includes(expected), `${expected}: ${page}`);
  assert.doesNotMatch(page, /[ąćęłńóśźż]|zł|Plandeki/i);
  const fonts = [...answer.toString('latin1').matchAll(/\/FontName \/([\w+-]+)/g)].map((match) => match[1]);
  assert.ok(fonts.length > 0);
  for (const font of fonts) assert.match(font, /Atkinson/);
});

test('an English quote of many lines names the company and the demo on every page', async () => {
  standIns.replies.anthropic = () => modelReply(readingOf(Array(15).fill({ ...cover, quantity: 1 })));
  const visitor = newEnglishVisitor();
  const [{ id }] = (await visitor.submit({ message: 'A long list' })).answer.enquiries;
  await visitor.as('owner');
  const { number } = enquiryIn(await visitor.prepare(id), id).quote;
  const { answer } = await visitor.sendQuote(number);
  const pages = await pagesOf((await openLink(server, { copyId: answer.copy, secret: answer.quotes.at(-1).linkSecret }).file()).answer);
  assert.ok(pages.length >= 3, String(pages.length));
  for (const page of pages) for (const words of ['Gustwick Covers', 'Sample document, made-up company.']) assert.ok(page.includes(words), page);
});
