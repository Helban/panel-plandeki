// Checks once a week that the public panel still works for a visitor, with one paid reading (about one cent).
// Usage: CHECK_KEY=… node scripts/weekly-check.js [address]. Ends with an error at the first thing that does not work.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const PUBLIC_ADDRESS = 'https://panel.helban.dev';
const TIMEOUT_MS = 20_000;
const WIDGET_START_MS = 5000;
const LIVE_READING_TIMEOUT_MS = 45_000;
// Turnstile's public test key. It stands on the address where new versions are tried, and there every token passes.
const TEST_SITE_KEY = '1x00000000000000000000AA';

const { CHECK_KEY } = process.env;
if (!CHECK_KEY) throw new Error('CHECK_KEY is not set');
const { origin } = new URL(process.argv[2] ?? PUBLIC_ADDRESS);

/** The way of a visitor from the message to a price, on the stored reading of the sample. Returns the message. */
const walkToPrice = async (page) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.setDefaultTimeout(TIMEOUT_MS);
  await page.goto(`${origin}/?start=zapytanie`);
  await page.click('#read-enquiry');
  await page.click('#wiata-2-heightMm-3000');
  await page.waitForSelector('#prepare-quote');
  assert.match(await page.innerText('#bar'), /4\s755,00/, 'the price of the sample');
  const message = await page.innerText('.message');
  await startOver(page);
  assert.deepEqual(pageErrors, [], 'errors on the page');
  return message;
};

/** Leaves no copy behind. */
const startOver = async (page) => {
  await page.click('#start-again');
  await page.click('#confirm-start-again');
  await page.waitForSelector('#read-enquiry');
};

const post = (path, { body, headers }) => fetch(`${origin}${path}`, {
  method: 'POST',
  headers: { Origin: origin, ...headers },
  body: JSON.stringify(body),
  signal: AbortSignal.timeout(LIVE_READING_TIMEOUT_MS),
});

/**
 * The key goes past Turnstile, so Turnstile is looked at on its own: its widget has to start on this address, and the
 * server has to be able to ask about a token. A wrong secret or a missing host name would stop every visitor.
 */
const checkTurnstile = async (page, message) => {
  const { siteKey } = await (await fetch(`${origin}/api/human-check`)).json();
  if (siteKey === TEST_SITE_KEY) return;
  const madeUp = await post('/api/enquiries', { body: { message, token: 'made up' } });
  assert.deepEqual([madeUp.status, await madeUp.json()], [403, { error: 'notVerified' }], 'a made up token');

  const complaints = [];
  page.on('console', (entry) => { if (/Turnstile.*Error: 1\d{5}/.test(entry.text())) complaints.push(entry.text()); });
  await page.goto(`${origin}/#nowe-zapytanie`);
  await page.fill('#message-text', message);
  const widget = page.waitForRequest((request) => request.url().startsWith('https://challenges.cloudflare.com/cdn-cgi/'));
  await page.click('#read-message');
  await widget;
  await page.waitForTimeout(WIDGET_START_MS);
  assert.deepEqual(complaints, [], 'the widget of Turnstile');
};

const checkRefusals = async (message) => {
  for (const headers of [{}, { 'X-Check-Key': 'not the key' }]) {
    const reply = await post('/api/enquiries', { body: { message }, headers });
    assert.deepEqual([reply.status, await reply.json()], [403, { error: 'notVerified' }], 'a program without the key');
  }
};

const checkLiveReading = async (message) => {
  const reply = await post('/api/enquiries', { body: { message }, headers: { 'X-Check-Key': CHECK_KEY } });
  const panel = await reply.json();
  assert.equal(reply.status, 200, `live reading: ${JSON.stringify(panel)}`);
  const [enquiry] = panel.enquiries;
  const session = reply.headers.get('Set-Cookie').split(';')[0];
  const cleared = await post('/api/start-over', { body: {}, headers: { Cookie: session, 'X-Panel-Copy': panel.copy } });
  assert.equal(cleared.status, 200, 'removing the copy');
  assert.deepEqual([enquiry.readingOrigin, enquiry.readingProblem], ['live', null], 'live reading');
  assert.deepEqual(enquiry.lines.map(({ quantity }) => quantity), [12, 1], 'quantities of the live reading');
};

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ locale: 'pl-PL' });
  const sample = await walkToPrice(page);
  // A sample as it stands is answered from its stored reading, a changed one goes to the model.
  const changed = sample.replace('6 sztuk', '12 sztuk');
  assert.notEqual(changed, sample, 'the sample with another number');
  await checkRefusals(changed);
  await checkTurnstile(page, changed);
  await checkLiveReading(changed);
} finally {
  await browser.close();
}
console.log(`${origin}: price of the sample, refusal without the key, Turnstile and a live reading: ok`);
