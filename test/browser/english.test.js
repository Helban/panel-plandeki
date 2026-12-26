import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { beforeEach, test } from 'node:test';
import { pagesOf } from '../../scripts/pdf-text.js';
import { openPanelBeforeEach, useCheck } from './panel.js';

const panel = openPanelBeforeEach({ hasGuide: true, path: '/en/' });
let page;
beforeEach(() => { ({ page } = panel); });

const plain = (text) => text.replace(/\s+/g, ' ').trim();
const POLISH = /[ąćęłńóśźż]|zł\b|plandek|zapytani|zleceni|\bofert/i;

/** The words on the screen and the ones only a screen reader says, but for the link to the other language. */
const everythingSaid = () => page.evaluate(() => {
  const spoken = [...document.querySelectorAll('[aria-label], [alt], [title]')].flatMap((node) => ['aria-label', 'alt', 'title'].map((name) => node.getAttribute(name) ?? ''));
  const copy = document.body.cloneNode(true);
  copy.querySelector('#other-language')?.remove();
  return [document.title, copy.textContent, ...spoken].join('\n');
});

const assertEnglish = async (where) => {
  const said = await everythingSaid();
  assert.doesNotMatch(said, POLISH, where);
  assert.doesNotMatch(said, /undefined|NaN|\[object/, where);
};

const priceTheFirst = async () => {
  await page.click('#read-enquiry');
  await page.click('#winter-covers-2-heightMm-3000');
  await page.waitForSelector('#prepare-quote');
};

const sendTheFirst = async () => {
  await priceTheFirst();
  await page.click('#prepare-quote');
  await page.click('#send-quote');
  await page.waitForSelector('#accept-quote');
};

test('the whole way from an email to the owner, pressing only what the steps say, without a word of Polish', async () => {
  const hint = async () => plain(await page.innerText('.guide-step.is-current .guide-hint'));
  await assertEnglish('the first screen');
  assert.match(await hint(), /Read the enquiry/);
  await page.click('#read-enquiry');
  await page.waitForSelector('#show-missing');
  await assertEnglish('what was read');
  assert.match(await hint(), /has no height/);
  await page.click('#show-missing');
  await page.click('#winter-covers-2-heightMm-3000');
  await page.waitForSelector('#prepare-quote');
  assert.equal(plain(await page.innerText('#bar .sums')), 'Net £2,061.00 VAT 20% £412.20 Gross £2,473.20');
  await page.click('#prepare-quote');
  await page.waitForSelector('#send-quote');
  await assertEnglish('the quote');
  await page.click('#send-quote');
  await page.waitForSelector('#accept-quote');
  assert.equal(new URL(page.url()).pathname, '/en/quote');
  await assertEnglish('the page of the customer');
  await page.click('#accept-quote');
  await page.waitForSelector('#answer-given');
  await assertEnglish('the answer');
  await page.click('#show-order');
  await page.waitForSelector('#order-day');
  assert.match(page.url(), /\/en\/#order\/46$/);
  await assertEnglish('the order');
  await page.click('#guide-as-crew');
  await page.waitForSelector('.crew-day');
  await assertEnglish('the crew');
  await page.click('#move-46-inSewing');
  await page.click('#guide-as-owner');
  await page.waitForSelector('.today');
  await assertEnglish('today');
  assert.match(await page.innerText('#guide'), /That’s the whole way/);
});

test('the name of the company stays in one line, also beside a bell with a number', async () => {
  const lineHeightOf = () => page.evaluate(() => document.querySelector('.brand').getBoundingClientRect().height);
  const oneLine = await lineHeightOf();
  await sendTheFirst();
  for (const address of [`${panel.address}/en/#today`, `${panel.address}/#zapytania`]) {
    await page.goto(address);
    await page.waitForSelector('#page-title');
    // Two digits are the most a visitor will see there.
    await page.evaluate(() => { document.getElementById('bell-count').textContent = '12'; });
    assert.equal(await lineHeightOf(), oneLine, address);
    const isOutside = await page.evaluate(() => document.querySelector('.brand-row').scrollWidth > document.querySelector('.side header').clientWidth);
    assert.equal(isOutside, false, address);
  }
});

test('every other screen speaks English too', async () => {
  await page.click('#sections a[href="#orders"]');
  const screens = ['#orders', '#order/41', '#order/44', '#quote/45', '#enquiry/sales-tunnel', '#enquiry/timber-sheets', '#new-enquiry', '#new-enquiry/winter-covers', '#notifications', '#customer/wobbly-plank'];
  for (const hash of screens) {
    await page.goto(`${panel.address}/en/${hash}`);
    await page.waitForSelector('#page-title');
    await assertEnglish(hash);
  }
});

test('the document of a sample and the two numbers for one curtain', async () => {
  await page.goto(`${panel.address}/en/#enquiry/sales-tunnel`);
  await page.click('#read-enquiry');
  await page.waitForSelector('#sales-tunnel-1-quantity-message');
  assert.deepEqual(
    await Promise.all(['message', 'document'].map((source) => page.innerText(`#sales-tunnel-1-quantity-${source}`))),
    ['In the email: 3 pcs', 'In the document: 5 pcs'],
  );
  assert.match(await page.innerText('.guide-step.is-current'), /says 3 side curtains, the document says 5/);
  await page.click('#sales-tunnel-1-quantity-message');
  await page.waitForSelector('#prepare-quote');
  const picture = await page.request.get(new URL(await page.getAttribute('.document-page img', 'src'), panel.address).href);
  assert.equal(picture.status(), 200);
  await assertEnglish('the document');
});

test('the switch of the language leads to the other start page and back, each with its own copy', async () => {
  await priceTheFirst();
  await page.click('#other-language');
  await page.waitForSelector('#read-enquiry');
  assert.equal(new URL(page.url()).pathname, '/');
  assert.equal(await page.getAttribute('html', 'lang'), 'pl');
  await page.click('#read-enquiry');
  await page.click('#wiata-2-heightMm-3000');
  assert.match(plain(await page.innerText('#bar .sums')), /4 755,00 zł/);
  await page.click('#other-language');
  await page.waitForSelector('#prepare-quote');
  assert.equal(new URL(page.url()).pathname, '/en/');
  assert.match(plain(await page.innerText('#bar .sums')), /£2,061\.00/);
});

test('the steps finished in one language stay finished after they are finished in the other', async () => {
  const finish = async (home, { orders, today }) => {
    await page.goto(`${panel.address}${home}${orders}`);
    await page.waitForSelector('#export-orders');
    if (await page.locator('#role-owner').isHidden()) await page.click('#guide-close');
    await page.click('#role-owner');
    await page.goto(`${panel.address}${home}${today}`);
    await page.waitForSelector('.today');
  };
  const lookedIn = () => page.evaluate(() => Object.keys(localStorage).filter((name) => name.startsWith('owner-looked')).toSorted());
  await finish('/en/', { orders: '#orders', today: '#today' });
  await finish('/', { orders: '#zlecenia', today: '#dzis' });
  assert.deepEqual(await lookedIn(), ['owner-looked-en', 'owner-looked-pl']);
});

test('a colour of two words is drawn as the one it means', async () => {
  const fillOf = (id) => page.getAttribute(`#${id}-1 polygon`, 'fill');
  await useCheck(page);
  const { modelReply, readingOf } = await import('../worker/stand-ins.js');
  const colours = { 'navy blue': '#25407a', 'light blue': '#6aaede', blue: '#2f74c0', multicoloured: '#fff' };
  const cover = { sourceText: 'x', name: 'Cover', catalogueCode: 'TARP-650', quantity: 1, quantityUnit: 'pcs', width: 4, widthUnit: 'm', widthInches: null, height: 3, heightUnit: 'm', heightInches: null, eyeletSpacing: null, eyeletUnit: 'NONE', conflict: '', installation: false };
  panel.standIns.replies.anthropic = () => modelReply(readingOf(Object.keys(colours).map((color) => ({ ...cover, color }))));
  await page.goto(`${panel.address}/en/#new-enquiry`);
  await page.fill('#message-text', 'Four covers');
  await page.click('#read-message');
  await page.waitForSelector('#new-1-4');
  assert.equal(await fillOf('new-1'), colours['navy blue']);
  const drawn = await page.locator('.lines polygon').evaluateAll((sheets) => sheets.map((sheet) => sheet.getAttribute('fill')));
  assert.deepEqual(drawn, Object.values(colours));
});

test('an English link behind the address of the Polish page still opens the English quote', async () => {
  await sendTheFirst();
  const { hash } = new URL(page.url());
  const stranger = await panel.newVisitorPage();
  await stranger.goto(`${panel.address}/oferta${hash}`);
  await stranger.waitForSelector('#accept-quote');
  assert.equal(new URL(stranger.url()).pathname, '/en/quote');
  assert.match(await stranger.innerText('h1'), /Quote no\.\s46/);
  assert.equal(await stranger.innerText('#demo-bar'), '');
  await stranger.context().close();
});

test('the link the office copies leads straight to the English page', async () => {
  await sendTheFirst();
  const { hash } = new URL(page.url());
  await page.goto(`${panel.address}/en/#quote/46`);
  assert.equal(await page.inputValue('#customer-link'), `${panel.address}/en/quote${hash}`);
});

test('the customer downloads the quote under an English name', async () => {
  await sendTheFirst();
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download-quote')]);
  assert.equal(download.suggestedFilename(), 'quote-46-gustwick-covers.pdf');
  const [file] = await pagesOf(await readFile(await download.path()));
  for (const amount of await page.locator('.locked-net, .sums dd').allInnerTexts()) assert.ok(file.includes(amount), amount);
});

test('the orders are saved as an English file', async () => {
  await page.goto(`${panel.address}/en/#orders`);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-orders')]);
  assert.match(download.suggestedFilename(), /^orders-\d{4}-\d\d-\d\d\.csv$/);
  const [header, first] = (await readFile(await download.path(), 'utf8')).slice(1).split('\r\n');
  assert.match(header, /^Number,Subject,Customer,/);
  assert.match(first, /^41,Compost bay sheet,.*,801\.00,160\.20,961\.20$/);
});

test('sizes typed the English way are saved, a comma is explained', async () => {
  await page.click('#read-enquiry');
  const height = '#winter-covers-2-heightMm';
  await page.fill(height, '2,5');
  await page.press(height, 'Enter');
  assert.equal(await page.innerText(`${height}-error`), 'Enter metres, for example 3.5, up to 1000');
  await page.fill(height, '2.5');
  await page.press(height, 'Enter');
  await page.waitForSelector('#prepare-quote');
  assert.equal(await page.inputValue(height), '2.5');
});

test('a message pasted in English comes back with the English form when nothing can be read', async () => {
  await useCheck(page);
  panel.standIns.replies.anthropic = () => ({ status: 500, body: { type: 'error', error: { type: 'api_error', message: 'down' } } });
  await page.goto(`${panel.address}/en/#new-enquiry`);
  await page.fill('#message-text', 'We need 3 covers');
  await page.click('#read-message');
  await page.waitForSelector('#reading-news');
  assert.match(await page.innerText('#reading-news'), /^Today’s limit of readings has run out/);
  await assertEnglish('the empty form');
});

for (const size of [{ width: 360, height: 640 }, { width: 320, height: 568 }]) {
  test(`the first English screen of a ${size.width} x ${size.height} phone fits its width and shows the button to press`, async () => {
    await page.setViewportSize(size);
    await page.goto(`${panel.address}/en/`);
    await page.reload();
    await page.waitForSelector('#read-enquiry');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);
    if (size.height >= 640) assert.ok((await page.locator('#read-enquiry').boundingBox()).y < size.height, 'the button is on the first screen');
    const { width, height } = await page.locator('#other-language').boundingBox();
    assert.ok(width >= 44 && height >= 44, `${width} x ${height}`);
  });
}
