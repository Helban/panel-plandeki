import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { documentRefusal, modelReply, readingOf, tarpaulin } from '../worker/stand-ins.js';
import { focusedId, isFocusInSight, openPanelBeforeEach, tabTo, useCheck } from './panel.js';

const PDF = 'public/dokumenty/oslony-stodoly.pdf';
const PHONE = { width: 390, height: 700 };
const WIDE = { width: 1720, height: 1000 };
const differing = {
  ...tarpaulin, sourceText: 'słowa z dokumentu', seenIn: 'OBA', quantity: null, differences: [{ field: 'quantity', inMessage: '4 szt.', inDocument: '6 szt.' }],
};

const panel = openPanelBeforeEach();
let page;
beforeEach(async () => {
  ({ page } = panel);
  panel.standIns.calls.anthropic.length = 0;
  panel.standIns.replies.anthropic = () => modelReply(readingOf([differing]));
  panel.standIns.replies.counting = () => ({ body: { input_tokens: 5000 } });
  await useCheck(page);
});

const openSample = async () => {
  await page.goto(`${panel.address}/#zapytanie/oslony-stodoly`);
  await page.click('#read-enquiry');
  await page.waitForSelector('.two-views');
};

const sendOwn = async (message = '') => {
  await page.click('#new-enquiry');
  await page.fill('#message-text', message);
  await page.setInputFiles('#message-document', PDF);
  await page.click('#read-message');
  await page.waitForSelector('#nowe-1-1');
};

const savedQuantity = (id, quantity) => page.waitForFunction(([field, value]) => document.getElementById(field)?.defaultValue === value, [`${id}-quantity`, quantity]);

test('the whole way by keyboard on a phone: two numbers stand side by side, the person picks one and can change it', async () => {
  await page.setViewportSize(PHONE);
  await openSample();
  await tabTo(page, 'oslony-stodoly-1-quantity-message');
  const [mail, document] = await Promise.all(['message', 'document'].map((source) => page.locator(`#oslony-stodoly-1-quantity-${source}`).boundingBox()));
  assert.equal(mail.y, document.y);
  assert.equal(await page.locator('.sums').count(), 0);

  await page.keyboard.press('Enter');
  await savedQuantity('oslony-stodoly-1', '4');
  assert.equal(await focusedId(page), 'oslony-stodoly-1-quantity-message');
  assert.equal(await page.getAttribute('#oslony-stodoly-1-quantity-message', 'aria-pressed'), 'true');
  assert.match(await page.innerText('#bar-text'), /2\s967,00/);

  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await savedQuantity('oslony-stodoly-1', '6');
  assert.equal(await page.getAttribute('#oslony-stodoly-1-quantity-message', 'aria-pressed'), 'false');
  assert.match(await page.innerText('#bar-text'), /3\s747,00/);
});

test('on a phone the lines and the document are two views, and a redraw keeps the one that is on', async () => {
  await page.setViewportSize(PHONE);
  await openSample();
  assert.deepEqual([await page.isVisible('.lines'), await page.isVisible('.document-view')], [true, false]);
  await page.click('#oslony-stodoly-2-compare');
  assert.deepEqual([await page.isVisible('.lines'), await page.isVisible('.document-page img')], [false, true]);
  assert.equal(await focusedId(page), 'document');
  assert.ok(await isFocusInSight(page));

  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await page.waitForLoadState('networkidle');
  assert.equal(await page.isVisible('.document-view'), true);

  await page.click('#show-lines');
  assert.equal(await focusedId(page), 'oslony-stodoly-2-compare');
  assert.ok(await isFocusInSight(page));

  await page.click('#show-document');
  await page.click('#show-missing');
  assert.equal(await page.isVisible('.lines'), true);
  assert.equal(await focusedId(page), 'oslony-stodoly-1-quantity-message');
  assert.ok(await isFocusInSight(page));
});

test('where there is room, the document stands beside the lines and nothing has to be switched', async () => {
  await page.setViewportSize(WIDE);
  await openSample();
  assert.equal(await page.isVisible('.view-switch'), false);
  const [lines, picture] = await Promise.all(['.lines', '.document-page'].map((part) => page.locator(part).first().boundingBox()));
  assert.ok(picture.x >= lines.x + lines.width);
  const loaded = await page.locator('.document-page img').evaluateAll((images) => Promise.all(images.map((image) => image.decode().then(() => image.naturalWidth))));
  assert.deepEqual(loaded, [1191, 1191]);
});

test('a file of the visitor is read and stays in the tab, and after a refresh the page says that it is gone', async () => {
  await sendOwn('4 sztuki, reszta w pliku');
  assert.match(await page.innerText('.lines-head'), /Wiadomość i dokument odczytało AI na żywo/);
  await page.click('#nowe-1-1-compare');
  assert.match(await page.getAttribute('#open-document', 'href'), /^blob:/);

  await page.reload();
  await page.click('#show-document');
  assert.match(await page.innerText('.document-view'), /Pliku nie zapisaliśmy\. Wgraj go ponownie, żeby porównać\./);
  const sent = panel.standIns.calls.anthropic.length;
  await page.setInputFiles('#attach-document', PDF);
  await page.waitForSelector('#open-document');
  assert.equal(panel.standIns.calls.anthropic.length, sent);
  assert.equal(await page.isVisible('.document-view'), true);
});

test('a sheet of the document can be read on a phone, before the reading and after it', async () => {
  await page.setViewportSize(PHONE);
  // The letters of the sheet are 15 px high at its full width of 794 px.
  const letterHeight = async () => 15 * (await page.locator('.document-page img').first().boundingBox()).width / 794;
  await page.goto(`${panel.address}/#zapytanie/oslony-stodoly`);
  await page.waitForSelector('.document-page img');
  assert.ok(await letterHeight() >= 12, `${await letterHeight()} px`);
  await page.click('#read-enquiry');
  await page.click('#show-document');
  assert.ok(await letterHeight() >= 12, `${await letterHeight()} px`);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
});

test('a document that came alone does not speak about a mail', async () => {
  await sendOwn();
  assert.match(await page.innerText('.lines-head'), /Dokument odczytało AI na żywo/);
  assert.equal(await page.innerText('#nowe-1-1-quantity-issue'), 'Liczba sztuk: dokument podaje dwie wartości');
  assert.doesNotMatch(await page.innerText('.two-views'), /mail/i);
});

const REFUSED = [
  ['with a password', () => documentRefusal('is password protected.'), /zabezpieczony hasłem/],
  ['damaged', () => documentRefusal('was not valid.'), /wygląda na uszkodzony/],
  ['too long', () => ({ body: { input_tokens: 50_000 } }), /za długi dla dema/],
];
for (const [kind, counting, sentence] of REFUSED) {
  test(`a file ${kind} is turned away with the reason, and what was typed stays`, async () => {
    panel.standIns.replies.counting = counting;
    await page.click('#new-enquiry');
    await page.fill('#message-text', 'Treść maila');
    await page.setInputFiles('#message-document', PDF);
    await page.click('#read-message');
    await page.waitForSelector('#notice p');
    assert.match(await page.innerText('#notice'), sentence);
    assert.equal(await page.inputValue('#message-text'), 'Treść maila');
    assert.equal(await page.evaluate(() => document.getElementById('message-document').files.length), 1);
    assert.equal(await page.getAttribute('#read-message', 'aria-disabled'), 'false');
  });
}

test('a file over the limit is told about at once, before anything is sent', async () => {
  await page.click('#new-enquiry');
  await page.setInputFiles('#message-document', { name: 'skan.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(2 * 1024 * 1024 + 1) });
  assert.match(await page.innerText('#message-document-problem'), /ma ponad 2 MB/);
  assert.equal(await page.isVisible('#message-document-remove'), false);
  await page.click('#read-message');
  assert.match(await page.innerText('#message-problem'), /wklej treść wiadomości albo wgraj PDF/);
  await page.setInputFiles('#message-document', PDF);
  assert.equal(await page.innerText('#message-document-problem'), '');
  await page.click('#message-document-remove');
  assert.equal(await page.evaluate(() => document.getElementById('message-document').files.length), 0);
});

test('typing by hand keeps the file in the tab and sends it nowhere', async () => {
  await page.click('#new-enquiry');
  await page.setInputFiles('#message-document', PDF);
  const [sent] = await Promise.all([page.waitForRequest((request) => request.method() === 'POST' && request.url().includes('/api/enquiries')), page.click('#type-by-hand')]);
  assert.deepEqual([new URL(sent.url()).pathname, JSON.parse(sent.postData()).hasDocument], ['/api/enquiries', true]);
  await page.waitForSelector('#nowe-1-1-quantity');
  await page.click('#show-document');
  assert.match(await page.getAttribute('#open-document', 'href'), /^blob:/);
  assert.equal(panel.standIns.calls.anthropic.length, 0);
});

for (const width of [320, 390, 834, 1280, 1720]) {
  test(`long words of a document fit a ${width} px wide screen, in both views`, async () => {
    await page.setViewportSize({ width, height: 700 });
    const word = 'Bezspacji'.repeat(6);
    panel.standIns.replies.anthropic = () => modelReply(readingOf([{ ...differing, sourceText: word, differences: [{ field: 'color', inMessage: word, inDocument: word.toUpperCase() }, ...differing.differences] }]));
    const isTooWide = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    await page.goto(`${panel.address}/#nowe-zapytanie`);
    await page.setInputFiles('#message-document', PDF);
    assert.equal(await isTooWide(), false, 'form');
    await page.click('#read-message');
    await page.waitForSelector('#nowe-1-1');
    assert.equal(await isTooWide(), false, 'lines');
    await page.reload();
    await page.waitForSelector('.two-views');
    if (await page.isVisible('#show-document')) await page.click('#show-document');
    assert.equal(await isTooWide(), false, 'document');
  });
}

test('a press the browser never reports the end of does not keep the page hidden', async () => {
  await page.route('**/api/panel', async (route) => {
    await new Promise((resolve) => { setTimeout(resolve, 300); });
    await route.continue();
  });
  await page.reload({ waitUntil: 'commit' });
  await page.waitForLoadState('domcontentloaded');
  await page.evaluate(() => {
    for (const type of ['pointerdown', 'pointerdown', 'pointerup']) setTimeout(() => document.dispatchEvent(new PointerEvent(type)), type === 'pointerup' ? 600 : 50);
  });
  await page.waitForSelector('#page-title');
});
