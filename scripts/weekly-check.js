// Checks once a week that the public panel still works for a visitor: the way to a quote in both languages and one PDF file, and
// two paid readings (about three cents), of a message in English and of a PDF in Polish, so that each language is read once.
// Needs pdftotext from poppler-utils.
// Usage: CHECK_KEY=… node scripts/weekly-check.js [address]. Ends with an error at the first thing that does not work.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { pagesOf } from './pdf-text.js';

const PUBLIC_ADDRESS = 'https://panel.helban.dev';
const TIMEOUT_MS = 20_000;
const WIDGET_START_MS = 5000;
const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const SAMPLE_WITH_DOCUMENT = 'oslony-stodoly';
const ENGLISH = { 'X-Panel-Language': 'en' };
const POLISH_WAY = { start: '/?start=zapytanie', height: '#wiata-2-heightMm-3000', net: /4\s755,00/, home: '/' };
const ENGLISH_WAY = { start: '/en/?start=enquiry', height: '#winter-covers-2-heightMm-3000', net: /£2,061\.00/, home: '/en/' };
const LIVE_READING_TIMEOUT_MS = 45_000;
// The Worker gives up on the browser that makes the file after 30 s.
const QUOTE_FILE_TIMEOUT_MS = 35_000;
// Turnstile's public test key. It stands on the address where new versions are tried, and there every token passes.
const TEST_SITE_KEY = '1x00000000000000000000AA';

const { CHECK_KEY } = process.env;
if (!CHECK_KEY) throw new Error('CHECK_KEY is not set');
const { origin } = new URL(process.argv[2] ?? PUBLIC_ADDRESS);

/**
 * The way of a visitor from the message to a quote, on the stored reading of the sample. `atQuote` looks at the page of the
 * customer. Returns the message.
 */
const walkToQuote = async (page, { start, height, net, home }, atQuote) => {
  const pageErrors = [];
  const noteError = (error) => pageErrors.push(String(error));
  page.on('pageerror', noteError);
  await page.goto(`${origin}${start}`);
  await page.click('#read-enquiry');
  await page.click(height);
  await page.waitForSelector('#prepare-quote');
  assert.match(await page.innerText('#bar'), net, `the price of the sample, ${start}`);
  const message = await page.innerText('.message');
  await page.click('#prepare-quote');
  await page.click('#send-quote');
  await page.waitForSelector('#accept-quote');
  await atQuote(page);
  await page.goto(`${origin}${home}`);
  await startOver(page);
  assert.deepEqual(pageErrors, [], `errors on the page, ${start}`);
  page.off('pageerror', noteError);
  return message;
};

/** Without a PDF file: the browser that prints it is the same for both languages, and its minutes are shared. */
const checkEnglishQuote = async (page) => {
  assert.equal(new URL(page.url()).pathname, '/en/quote');
  const shown = plain(await page.innerText('.sheet'));
  for (const words of ['Gustwick Covers', 'Quote no. 46', 'Crooked Mast Boatyard', '£2,473.20', 'Sample document, made-up company.']) {
    assert.ok(shown.includes(words), `the English quote has no "${words}"`);
  }
};

const plain = (text) => text.replace(/\s+/g, ' ').trim();

/** Presses the button of the customer. The file has to hold the amounts the page shows. */
const checkQuoteFile = async (page) => {
  await page.click('#download-quote');
  const news = page.locator('#quote-file-news').filter({ hasNotText: 'Przygotowuję' });
  const link = page.locator('#quote-file-news a');
  await news.waitFor({ timeout: QUOTE_FILE_TIMEOUT_MS });
  assert.equal(await link.count(), 1, `the file of the quote: ${await news.innerText()}`);
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const pages = await pagesOf(await readFile(await download.path()));
  assert.equal(pages.length, 1, 'pages of the file');
  const shown = await page.locator('h1, .locked-net, .sums dd, .words .name').allInnerTexts();
  for (const words of [...shown.map(plain), 'Skład Drewna Siedem Sęków', 'Dokument przykładowy, firma zmyślona.']) {
    assert.ok(pages[0].includes(words), `the file of the quote has no "${words}"`);
  }
};

/** Leaves no copy behind. */
const startOver = async (page) => {
  await page.click('#start-again');
  await page.click('#confirm-start-again');
  await page.waitForSelector('#read-enquiry');
};

const send = (path, { body, headers }) => fetch(`${origin}${path}`, {
  method: 'POST',
  headers: { Origin: origin, ...headers },
  body,
  signal: AbortSignal.timeout(LIVE_READING_TIMEOUT_MS),
});

const post = (path, { body, headers }) => send(path, { body: JSON.stringify(body), headers });

/**
 * The key goes past Turnstile, so Turnstile is looked at on its own: its widget has to start on this address, and the
 * server has to be able to ask about a token. A wrong secret or a missing host name would stop every visitor.
 */
const checkTurnstile = async (page, message) => {
  const { siteKey } = await (await fetch(`${origin}/api/human-check`)).json();
  if (siteKey === TEST_SITE_KEY) return;
  const madeUp = await post('/api/enquiries', { body: { message, token: 'made up' }, headers: ENGLISH });
  assert.deepEqual([madeUp.status, await madeUp.json()], [403, { error: 'notVerified' }], 'a made up token');

  await page.goto(origin);
  await page.addScriptTag({ url: TURNSTILE_SCRIPT });
  const widget = page.waitForRequest((request) => request.url().startsWith('https://challenges.cloudflare.com/cdn-cgi/'));
  // A widget of our own, because the one of the page keeps its errors to itself.
  await page.evaluate((sitekey) => {
    window.widgetErrors = [];
    window.turnstile.render(document.body.appendChild(document.createElement('div')), {
      sitekey, 'error-callback': (code) => window.widgetErrors.push(String(code)),
    });
  }, siteKey);
  await widget;
  await page.waitForTimeout(WIDGET_START_MS);
  // Codes that begin with 1 are about the key and the host, except for 1106.., a visitor who took too long. The others
  // doubt the visitor, and this one is a program.
  const setupErrors = (await page.evaluate(() => window.widgetErrors)).filter((code) => /^1(?!106)\d{5}$/.test(code));
  assert.deepEqual(setupErrors, [], 'the widget of Turnstile');
  for (const address of ['/#nowe-zapytanie', '/en/#new-enquiry']) await checkOwnWidget(page, message, address);
};

/** The page itself has to ask Turnstile too, when somebody sends a message to be read. */
const checkOwnWidget = async (page, message, address) => {
  await page.goto(`${origin}${address}`);
  await page.reload();
  await page.fill('#message-text', message);
  // Should Turnstile let this program through, the message must not become one more paid reading.
  await page.route('**/api/enquiries', (route) => route.abort());
  const widget = page.waitForRequest((request) => request.url().startsWith('https://challenges.cloudflare.com/cdn-cgi/'));
  await page.click('#read-message');
  await widget;
  await page.unroute('**/api/enquiries');
};

const checkRefusals = async (message) => {
  for (const headers of [{}, { 'X-Check-Key': 'not the key' }]) {
    const reply = await post('/api/enquiries', { body: { message }, headers: { ...ENGLISH, ...headers } });
    assert.deepEqual([reply.status, await reply.json()], [403, { error: 'notVerified' }], 'a program without the key');
  }
  const form = await send('/api/enquiries/with-document', { body: 'x', headers: { 'Content-Type': 'multipart/form-data; boundary=x' } });
  assert.deepEqual([form.status, await form.json()], [403, { error: 'notVerified' }], 'a file from a program without the key');
};

/** Returns the enquiry that a reply to a live reading adds, and removes the copy made for it. */
const addedEnquiry = async (reply, about, language = {}) => {
  const panel = await reply.json();
  assert.equal(reply.status, 200, `${about}: ${JSON.stringify(panel)}`);
  const [enquiry] = panel.enquiries;
  const session = reply.headers.get('Set-Cookie').split(';')[0];
  const cleared = await post('/api/start-over', { body: {}, headers: { ...language, Cookie: session, 'X-Panel-Copy': panel.copy } });
  assert.equal(cleared.status, 200, 'removing the copy');
  assert.deepEqual([enquiry.readingOrigin, enquiry.readingProblem], ['live', null], about);
  return enquiry;
};

const checkLiveReading = async (message) => {
  const reply = await post('/api/enquiries', { body: { message }, headers: { ...ENGLISH, 'X-Check-Key': CHECK_KEY } });
  const enquiry = await addedEnquiry(reply, 'live reading', ENGLISH);
  assert.deepEqual(enquiry.lines.map(({ quantity }) => quantity), [16, 1], 'quantities of the live reading');
};

/** The sample document with another number in the message: the two have to stand beside each other. */
const checkDocumentReading = async () => {
  const { enquiries } = await (await fetch(`${origin}/api/panel`)).json();
  const { body: sample, document } = enquiries.find(({ id }) => id === SAMPLE_WITH_DOCUMENT);
  const message = sample.replace('4 osłony', '5 osłon');
  assert.notEqual(message, sample, 'the message of the sample with a document');
  const form = new FormData();
  form.append('message', message);
  form.append('document', await (await fetch(`${origin}${document.file}`)).blob(), 'zapytanie.pdf');
  // Packed beforehand, so that the request says how long it is.
  const packed = new Response(form);
  const reply = await send('/api/enquiries/with-document', {
    body: await packed.arrayBuffer(), headers: { 'Content-Type': packed.headers.get('Content-Type'), 'X-Check-Key': CHECK_KEY },
  });
  const { lines } = await addedEnquiry(reply, 'reading of a PDF');
  const differences = lines.flatMap(({ issues }) => issues).filter(({ kind }) => kind === 'difference');
  assert.deepEqual(differences.map(({ message: mail, document: sheet }) => [mail.value, sheet.value]), [[5, 6]], 'the numbers of the message and of the PDF');
};

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ locale: 'pl-PL' });
  page.setDefaultTimeout(TIMEOUT_MS);
  await walkToQuote(page, POLISH_WAY, checkQuoteFile);
  const sample = await walkToQuote(page, ENGLISH_WAY, checkEnglishQuote);
  // A sample as it stands is answered from its stored reading, a changed one goes to the model.
  const changed = sample.replace('8 covers', '16 covers');
  assert.notEqual(changed, sample, 'the sample with another number');
  await checkRefusals(changed);
  await checkTurnstile(page, changed);
  await checkLiveReading(changed);
  await checkDocumentReading();
} finally {
  await browser.close();
}
console.log(`${origin}: quote of the sample in both languages and a PDF file, refusal without the key, Turnstile, a live reading in English and one of a PDF: ok`);
