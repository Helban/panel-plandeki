import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { beforeEach, test } from 'node:test';
import { pagesOf } from '../../scripts/pdf-text.js';
import { focusedId, openPanelBeforeEach } from './panel.js';

const panel = openPanelBeforeEach();
let page;
beforeEach(() => { ({ page } = panel); });

const FILE_NAME = 'oferta-46-plandeki-wichura.pdf';
const FILE_ROUTE = '**/api/customer-quote/file';

const sendQuote = async () => {
  await page.goto(`${panel.address}/#zapytanie/ogrodek`);
  await page.click('#prepare-quote');
  await page.click('#send-quote');
  await page.waitForSelector('#accept-quote');
};

const downloaded = async (press) => {
  const [download] = await Promise.all([page.waitForEvent('download'), press()]);
  return { name: download.suggestedFilename(), pages: await pagesOf(await readFile(await download.path())) };
};

const plain = (text) => text.replace(/\s+/g, ' ');

const refuseWith = (status, code) =>
  page.route(FILE_ROUTE, (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ error: code }) }));

const news = () => page.innerText('#quote-file-news');

test('the customer downloads the quote with the amounts of the page', async () => {
  await sendQuote();
  const amounts = (await page.locator('.locked-net, .sums dd').allInnerTexts()).map(plain);
  assert.equal(amounts.length, 4);
  const { name, pages: [file] } = await downloaded(() => page.click('#download-quote'));
  assert.equal(name, FILE_NAME);
  for (const amount of amounts) assert.ok(file.includes(amount), amount);
  assert.match(await news(), /^Plik gotowy: oferta-46/);
  assert.equal(await page.getAttribute('#quote-file-news a', 'download'), FILE_NAME);
});

test('a second press takes the file the page already has, and the answer of the customer makes a new one', async () => {
  await sendQuote();
  let asked = 0;
  await page.route(FILE_ROUTE, (route) => { asked += 1; return route.continue(); });
  await downloaded(() => page.click('#download-quote'));
  await downloaded(() => page.click('#download-quote'));
  assert.equal(asked, 1);
  await page.click('#accept-quote');
  await page.waitForSelector('#answer-given');
  assert.equal(await news(), '');
  const { pages: [file] } = await downloaded(() => page.click('#download-quote'));
  assert.match(file, /Oferta przyjęta/);
  assert.equal(asked, 2);
});

test('while the file is being made, a second press and a redraw change nothing', async () => {
  await sendQuote();
  let asked = 0;
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(FILE_ROUTE, async (route) => {
    asked += 1;
    await held;
    await route.continue();
  });
  await page.focus('#download-quote');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('quote-file-news').textContent.startsWith('Przygotowuję plik'));
  await page.keyboard.press('Enter');
  assert.equal(await page.getAttribute('#download-quote', 'aria-disabled'), 'true');

  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForLoadState('networkidle').catch(() => {});
  assert.match(await news(), /^Przygotowuję plik/);
  assert.equal(await focusedId(page), 'download-quote');
  assert.equal(asked, 1);

  const { name } = await downloaded(() => release());
  assert.equal(name, FILE_NAME);
  assert.match(await news(), /^Plik gotowy/);
});

test('the customer can accept the quote while the file is still being made', async () => {
  await sendQuote();
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(FILE_ROUTE, async (route) => {
    await held;
    await route.abort();
  });
  await page.click('#download-quote');
  await page.click('#accept-quote');
  await page.waitForSelector('#answer-given');
  release();
});

for (const [code, status, reason] of [
  ['tooManyFiles', 429, /limit plików PDF się skończył/],
  ['fileUnavailable', 503, /nie odpowiada/],
  ['unavailable', 503, /nie odpowiada/],
]) {
  test(`${code}: the page says why there is no file, and printing still works`, async () => {
    await sendQuote();
    await refuseWith(status, code);
    await page.click('#download-quote');
    await page.waitForSelector('#quote-file-news.is-problem');
    assert.match(await news(), reason);
    assert.match(await news(), /Naciśnij „Drukuj”/);
    await page.evaluate(() => { window.print = () => { window.isPrinted = true; }; });
    await page.click('#print-quote');
    assert.equal(await page.evaluate(() => window.isPrinted), true);
    assert.equal(await page.getAttribute('#download-quote', 'aria-disabled'), 'false', 'it can be tried again');
  });
}

test('an answer that nobody foresaw does not leave the button dead', async () => {
  await sendQuote();
  await page.route(FILE_ROUTE, (route) => route.fulfill({ status: 503, contentType: 'application/json', body: 'null' }));
  await page.click('#download-quote');
  await page.waitForSelector('#quote-file-news.is-problem');
  assert.match(await news(), /nie odpowiada/);
  assert.equal(await page.getAttribute('#download-quote', 'aria-disabled'), 'false');
});

test('the panel has the same file once the quote is sent, and not before', async () => {
  await page.goto(`${panel.address}/#zapytanie/ogrodek`);
  await page.click('#prepare-quote');
  await page.waitForSelector('#send-quote');
  assert.equal(await page.locator('#download-quote').count(), 0, 'a draft');
  await page.click('#send-quote');
  await page.waitForSelector('#accept-quote');
  await page.click('#demo-bar a');
  await page.waitForSelector('#customer-link');
  const net = plain(await page.innerText('.sums .net-sum dd'));
  const { name, pages: [file] } = await downloaded(() => page.click('#download-quote'));
  assert.equal(name, FILE_NAME);
  assert.ok(file.includes(net));

  await page.click('#withdraw-quote');
  await page.waitForSelector('#ogrodek-1-quantity');
  await page.goto(`${panel.address}/#oferta/46`);
  await page.waitForSelector('.quote-state');
  assert.equal(await page.locator('#download-quote').count(), 0, 'a withdrawn quote');
});

test('without a file the panel says where to print the quote', async () => {
  await sendQuote();
  await page.click('#demo-bar a');
  await page.waitForSelector('#customer-link');
  await refuseWith(429, 'tooManyFiles');
  await page.click('#download-quote');
  await page.waitForSelector('#quote-file-news.is-problem');
  assert.match(await news(), /„Zobacz jako klient”/);
  assert.ok(await page.getByRole('link', { name: 'Zobacz jako klient' }).isVisible());
});

test('on a phone the news about the file is not hidden behind the bar with the total', async () => {
  await sendQuote();
  await page.click('#demo-bar a');
  await page.waitForSelector('#customer-link');
  await page.setViewportSize({ width: 390, height: 700 });
  await refuseWith(429, 'tooManyFiles');
  // The worst place: the button just above the bar.
  await page.evaluate(() => {
    const gap = document.getElementById('bar').getBoundingClientRect().top - document.getElementById('download-quote').getBoundingClientRect().bottom;
    window.scrollBy(0, -gap);
  });
  await page.click('#download-quote');
  await page.waitForSelector('#quote-file-news.is-problem');
  const [words, bar] = await Promise.all(['#quote-file-news', '#bar'].map((part) => page.locator(part).boundingBox()));
  assert.ok(words.y + words.height <= bar.y, JSON.stringify({ words, bar }));
});

test('on paper there is no word about the file, and on the narrowest phone the buttons fit', async () => {
  await sendQuote();
  await refuseWith(429, 'tooManyFiles');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.click('#download-quote');
  await page.waitForSelector('#quote-file-news.is-problem');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.isVisible('#quote-file-news'), false);
});
