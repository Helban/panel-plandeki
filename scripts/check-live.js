// Checks a deployed panel as two separate visitors.
// Usage: node scripts/check-live.js <address> [seconds a copy lives, to wait for its removal]
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

const EXPIRY_MARGIN_SECONDS = 5;

const [address, lifetimeSeconds] = process.argv.slice(2);
if (!address) throw new Error('Give the address of the panel');
const origin = new URL(address).origin;

const newVisitor = () => {
  let cookie = null;
  const send = async (path, options = {}) => {
    const headers = { Origin: origin, ...(cookie && { Cookie: cookie }) };
    const reply = await fetch(`${origin}${path}`, { ...options, headers });
    const setCookie = reply.headers.get('Set-Cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { status: reply.status, panel: await reply.json() };
  };
  return {
    open: () => send('/api/panel'),
    markAsRead: () => send('/api/enquiries/wiata/status', { method: 'POST', body: '{"status":"read"}' }),
  };
};

const statusOf = ({ panel }) => panel.enquiries.find((enquiry) => enquiry.id === 'wiata').status;

for (const path of ['/', '/api/panel']) {
  const reply = await fetch(`${origin}${path}`);
  assert.equal(reply.headers.get('X-Robots-Tag'), 'noindex', path);
  await reply.body.cancel();
}
console.log('noindex: ok');

const owner = newVisitor();
const stranger = newVisitor();
assert.equal((await owner.markAsRead()).status, 200);
assert.equal(statusOf(await owner.open()), 'read');
assert.equal(statusOf(await stranger.open()), 'new');
console.log('the change stays after a refresh and only its owner sees it: ok');

if (lifetimeSeconds) {
  await sleep((Number(lifetimeSeconds) + EXPIRY_MARGIN_SECONDS) * 1000);
  assert.deepEqual(await owner.open(), { status: 410, panel: { error: 'copyExpired' } });
  console.log(`the copy is gone after ${lifetimeSeconds} s: ok`);
}
