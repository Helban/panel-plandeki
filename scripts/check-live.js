// Checks a deployed panel as two separate visitors.
// Usage: node scripts/check-live.js <address> [seconds a copy lives, to wait for its removal]
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const EXPIRY_MARGIN_SECONDS = 5;
const ROLLOUT_LIMIT_MS = 120_000;
const ROLLOUT_POLL_MS = 2000;
const GOOD_ROUNDS_IN_A_ROW = 3;

const [address, lifetimeSeconds] = process.argv.slice(2);
if (!address) throw new Error('Give the address of the panel');
const origin = new URL(address).origin;

const publicDirectory = new URL('../public/', import.meta.url);
const servedFiles = readdirSync(publicDirectory, { recursive: true }).filter((file) => /\.(js|css|woff2)$/.test(file));
const isServedAsHere = async (file) => {
  const reply = await fetch(`${origin}/${file}`);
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

const newVisitor = () => {
  let cookie = null;
  const send = async (path, options = {}) => {
    const headers = { Origin: origin, ...(cookie && { Cookie: cookie }), ...options.headers };
    const reply = await fetch(`${origin}${path}`, { ...options, headers });
    const setCookie = reply.headers.get('Set-Cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { status: reply.status, panel: await reply.json() };
  };
  return {
    open: () => send('/api/panel'),
    readEnquiry: () => send('/api/enquiries/wiata/read', { method: 'POST', body: '{}' }),
    prepareQuote: () => send('/api/enquiries/wiata/quote', { method: 'POST' }),
    sendQuote: () => send('/api/quotes/1/send', { method: 'POST' }),
    openLink: (link) => send('/api/customer-quote', { headers: { Authorization: `Bearer ${link}` } }),
    accept: (link) => send('/api/customer-quote/accept', { method: 'POST', headers: { Authorization: `Bearer ${link}` } }),
    chooseHeight: () => send('/api/lines/wiata-2', { method: 'POST', body: '{"field":"heightMm","value":3000}' }),
  };
};

const gateEnquiry = ({ panel }) => panel.enquiries.find((enquiry) => enquiry.id === 'wiata');

for (const path of ['/', '/oferta', '/api/panel']) {
  const reply = await fetch(`${origin}${path}`);
  assert.equal(reply.headers.get('X-Robots-Tag'), 'noindex', path);
  await reply.body.cancel();
}
console.log('noindex: ok');

const owner = newVisitor();
const stranger = newVisitor();
assert.equal((await owner.readEnquiry()).status, 200);
assert.equal((await owner.chooseHeight()).status, 200);
assert.deepEqual(gateEnquiry(await owner.open()).total, { net: 475500, vat: 109365, gross: 584865 });
assert.equal(gateEnquiry(await stranger.open()).status, 'new');
console.log('4 755,00 / 1 093,65 / 5 848,65 after a refresh, and only for its owner: ok');

assert.equal((await owner.prepareQuote()).status, 200);
const { panel: sent } = await owner.sendQuote();
const link = `${sent.copy}.${sent.quotes[0].linkSecret}`;
const wrongLink = `${sent.copy}.${'0'.repeat(64)}`;
assert.equal((await stranger.openLink(wrongLink)).status, 410);
assert.equal((await stranger.accept(wrongLink)).status, 410);
assert.equal((await stranger.openLink(link)).panel.isOwner, false);
const answers = await Promise.all([stranger.accept(link), stranger.accept(link)]);
assert.deepEqual(answers.map(({ status, panel }) => [status, panel.quote.status]), [[200, 'accepted'], [200, 'accepted']]);
assert.equal(gateEnquiry(await stranger.open()).status, 'new');
assert.equal((await owner.open()).panel.quotes[0].status, 'accepted');
console.log('a stranger accepts by link, a wrong secret is refused: ok');

if (lifetimeSeconds) {
  await sleep((Number(lifetimeSeconds) + EXPIRY_MARGIN_SECONDS) * 1000);
  assert.deepEqual(await owner.open(), { status: 410, panel: { error: 'copyExpired' } });
  console.log(`the copy is gone after ${lifetimeSeconds} s: ok`);
}
