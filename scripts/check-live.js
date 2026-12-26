// Checks a deployed panel as two separate visitors.
// Usage: node scripts/check-live.js <address> [seconds a copy lives, to wait for its removal] [off]
// With the seconds given it is the address of `--mode check`, where the Turnstile test key lets this script
// through, and then it also reads one message of each language live. That costs about two cents. With `off` the API key there has
// been replaced by a wrong one, and the way to a price has to work without the model.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const PUBLIC_HOST = 'panel.helban.dev';
const EXPIRY_MARGIN_SECONDS = 5;
const ROLLOUT_LIMIT_MS = 120_000;
const ROLLOUT_POLL_MS = 2000;
const GOOD_ROUNDS_IN_A_ROW = 3;

const [address, lifetimeSeconds, keyState] = process.argv.slice(2);
if (!address) throw new Error('Give the address of the panel');
const origin = new URL(address).origin;

const publicDirectory = new URL('../public/', import.meta.url);
const servedFiles = readdirSync(publicDirectory, { recursive: true }).filter((file) => /\.(html|js|css|woff2|svg|png|pdf|xml)$|^robots\.txt$/.test(file));
/** The pages are served without the file name. */
const addressOf = (file) => `${origin}/${file.replace(/^index\.html$/, '').replace(/\.html$/, '')}`;
const isServedAsHere = async (file) => {
  const reply = await fetch(addressOf(file));
  return Buffer.from(await reply.arrayBuffer()).equals(readFileSync(new URL(file, publicDirectory)));
};
const outdatedFiles = async () => {
  const matches = await Promise.all(servedFiles.map(isServedAsHere));
  return servedFiles.filter((_, index) => !matches[index]);
};

// Right after a deploy the old and the new version answer in turns, so one good round proves nothing.
const deadline = Date.now() + ROLLOUT_LIMIT_MS;
for (let goodRounds = 0; goodRounds < GOOD_ROUNDS_IN_A_ROW;) {
  const outdated = await outdatedFiles();
  goodRounds = outdated.length === 0 ? goodRounds + 1 : 0;
  assert.ok(goodRounds > 0 || Date.now() < deadline, `not the ones in public/: ${outdated.join(', ')}`);
  await sleep(ROLLOUT_POLL_MS);
}
console.log(`${servedFiles.length} files are the ones in public/: ok`);

const insecure = await fetch(origin.replace('https:', 'http:'), { redirect: 'manual' });
assert.equal(insecure.status, 308);
console.log('http goes to https: ok');

const newVisitor = (language = 'pl') => {
  let cookie = null;
  const send = async (path, options = {}) => {
    const headers = { Origin: origin, 'X-Panel-Language': language, ...(cookie && { Cookie: cookie }), ...options.headers };
    const reply = await fetch(`${origin}${path}`, { ...options, headers });
    const setCookie = reply.headers.get('Set-Cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { status: reply.status, panel: await reply.json() };
  };
  return {
    open: () => send('/api/panel'),
    readEnquiry: (id = 'wiata') => send(`/api/enquiries/${id}/read`, { method: 'POST', body: '{}' }),
    prepareQuote: (id = 'wiata') => send(`/api/enquiries/${id}/quote`, { method: 'POST' }),
    sendQuote: (number) => send(`/api/quotes/${number}/send`, { method: 'POST' }),
    move: (number, stage) => send(`/api/orders/${number}/stage`, { method: 'POST', body: JSON.stringify({ stage }) }),
    as: (role) => send('/api/role', { method: 'POST', body: JSON.stringify({ role }) }),
    approve: (number) => send(`/api/quotes/${number}/approve`, { method: 'POST' }),
    openLink: (link) => send('/api/customer-quote', { headers: { Authorization: `Bearer ${link}` } }),
    submit: (submission) => send('/api/enquiries', { method: 'POST', body: JSON.stringify(submission) }),
    askForFile: (link) => send('/api/customer-quote/file', { method: 'POST', headers: { Authorization: `Bearer ${link}` } }),
    accept: (link) => send('/api/customer-quote/accept', { method: 'POST', headers: { Authorization: `Bearer ${link}` } }),
    correct: (lineId, field, value) => send(`/api/lines/${lineId}`, { method: 'POST', body: JSON.stringify({ field, value }) }),
  };
};

const gateEnquiry = ({ panel }) => panel.enquiries.find((enquiry) => enquiry.id === 'wiata');

const isPublic = new URL(origin).hostname === PUBLIC_HOST;
const START_PAGES = ['/', '/en/'];
for (const path of [...START_PAGES, '/oferta', '/en/quote', '/api/panel']) {
  const reply = await fetch(`${origin}${path}`);
  assert.equal(reply.headers.get('X-Robots-Tag'), isPublic && START_PAGES.includes(path) ? null : 'noindex', path);
  await reply.body.cancel();
}
console.log(`${isPublic ? 'only the start pages may be found' : 'nothing here may be found'} by a search engine: ok`);

const owner = newVisitor();
const stranger = newVisitor();
assert.equal((await owner.readEnquiry()).status, 200);
assert.equal((await owner.correct('wiata-2', 'heightMm', 3000)).status, 200);
assert.deepEqual(gateEnquiry(await owner.open()).total, { net: 475500, vat: 109365, gross: 584865 });
assert.equal(gateEnquiry(await stranger.open()).status, 'new');
console.log('4 755,00 / 1 093,65 / 5 848,65 after a refresh, and only for its owner: ok');

const { number } = gateEnquiry(await owner.prepareQuote()).quote;
const { panel: sent } = await owner.sendQuote(number);
const link = `${sent.copy}.${sent.quotes.at(-1).linkSecret}`;
const wrongLink = `${sent.copy}.${'0'.repeat(64)}`;
assert.equal((await stranger.openLink(wrongLink)).status, 410);
assert.equal((await stranger.accept(wrongLink)).status, 410);
assert.equal((await stranger.askForFile(wrongLink)).status, 410);
assert.equal((await stranger.openLink(link)).panel.isOwner, false);
const answers = await Promise.all([stranger.accept(link), stranger.accept(link)]);
assert.deepEqual(answers.map(({ status, panel }) => [status, panel.quote.status]), [[200, 'accepted'], [200, 'accepted']]);
assert.equal(gateEnquiry(await stranger.open()).status, 'new');
assert.equal((await owner.open()).panel.quotes.at(-1).status, 'accepted');
console.log('a stranger accepts by link, a wrong secret is refused: ok');

const english = newVisitor('en');
await english.readEnquiry('winter-covers');
await english.correct('winter-covers-2', 'heightMm', 3000);
const { panel: priced } = await english.prepareQuote('winter-covers');
const englishMessage = priced.enquiries.find(({ id }) => id === 'winter-covers').body;
assert.deepEqual(priced.quotes.at(-1).total, { net: 206100, vat: 41220, gross: 247320 });
const { panel: sentInEnglish } = await english.sendQuote(priced.quotes.at(-1).number);
const { panel: opened } = await newVisitor('pl').openLink(`${sentInEnglish.copy}.${sentInEnglish.quotes.at(-1).linkSecret}`);
assert.deepEqual([opened.language, opened.quote.customer.name], ['en', 'Crooked Mast Boatyard']);
console.log('2,061.00 / 412.20 / 2,473.20 in English, and its link opens an English quote: ok');

const { panel: moved } = await owner.move(number, 'done');
const order = moved.orders.find((candidate) => candidate.number === number);
assert.deepEqual([order.stage, order.history.at(-1).kind], ['done', 'stageMoved']);
assert.ok(order.history.some(({ kind, from, to }) => kind === 'lineCorrected' && from === null && to === 3000));
assert.equal((await stranger.move(number, 'ready')).status, 422);
console.log('the order moves for its owner only, and the history tells the whole way: ok');

const WAITING_SAMPLE = 45;
const clerk = newVisitor();
assert.deepEqual(await clerk.approve(WAITING_SAMPLE), { status: 403, panel: { error: 'notYourRole' } });
assert.deepEqual(await clerk.sendQuote(WAITING_SAMPLE), { status: 422, panel: { error: 'needsApproval' } });
await clerk.as('owner');
assert.equal((await clerk.approve(WAITING_SAMPLE)).panel.quotes.at(-1).status, 'draft');
console.log('a big quote waits for the owner, and only she can let it out: ok');

const PRICES = /price|net"|vat|gross|total|quotes"|enquiries"/i;
assert.match(JSON.stringify((await clerk.open()).panel), PRICES);
const { panel: crewPanel } = await clerk.as('crew');
assert.doesNotMatch(JSON.stringify(crewPanel), PRICES);
assert.equal(crewPanel.orders.length, 4);
assert.equal((await clerk.prepareQuote()).status, 403);
console.log('the crew gets the orders without a price: ok');

const TWELVE = gateEnquiry(await stranger.open()).body.replace('6 sztuk', '12 sztuk');
const intruder = newVisitor();
assert.deepEqual(await intruder.submit({ message: TWELVE }), { status: 403, panel: { error: 'notVerified' } });
console.log('no live reading without a passed check: ok');

if (lifetimeSeconds) {
  const visitor = newVisitor();
  const { panel: live } = await visitor.submit({ message: TWELVE, basedOn: 'wiata', token: 'XXXX.DUMMY.TOKEN.XXXX' });
  const [read] = live.enquiries;
  if (keyState === 'off') {
    assert.deepEqual([read.readingOrigin, read.readingProblem, read.body], ['manual', 'unavailable', TWELVE]);
    for (const [field, value] of [['quantity', 2], ['widthMm', 3000], ['heightMm', 2000], ['installation', false]]) {
      await visitor.correct(read.lines[0].id, field, value);
    }
    assert.equal((await visitor.open()).panel.enquiries[0].total.net, 54000);
    console.log('without the model the message stays and the form leads to a price: ok');
  } else {
    const sixteen = englishMessage.replace('8 covers', '16 covers');
    const { panel: liveInEnglish } = await newVisitor('en').submit({ message: sixteen, token: 'XXXX.DUMMY.TOKEN.XXXX' });
    assert.deepEqual([liveInEnglish.enquiries[0].readingOrigin, liveInEnglish.enquiries[0].lines.map(({ quantity }) => quantity)], ['live', [16, 1]]);
    assert.deepEqual([read.readingOrigin, read.readingProblem, read.lines.map(({ quantity }) => quantity)], ['live', null, [12, 1]]);
    console.log('a changed message is read live in both languages: ok');
  }

  await sleep((Number(lifetimeSeconds) + EXPIRY_MARGIN_SECONDS) * 1000);
  assert.deepEqual(await owner.open(), { status: 410, panel: { error: 'copyExpired' } });
  console.log(`the copy is gone after ${lifetimeSeconds} s: ok`);
}
