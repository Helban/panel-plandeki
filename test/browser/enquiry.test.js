import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { focusedId as focusedIdOn, openPanelBeforeEach } from './panel.js';

const PHONE = { width: 390, height: 600 };
const SLOW_REPLY_MS = 300;

const panel = openPanelBeforeEach();
let page;
beforeEach(async () => {
  ({ page } = panel);
  await page.click('#read-enquiry');
  await page.waitForSelector('#wiata-2-heightMm');
});

const quantity = '#wiata-1-quantity';
const width = '#wiata-1-widthMm';
const height = '#wiata-1-heightMm';
const focusedId = () => focusedIdOn(page);
const total = async () => (await page.innerText('#bar-text')).replace(/\s+/g, ' ').trim();

/** Collects corrections sent to the Worker; the reply comes late, so the person is already further on. */
const slowCorrections = async () => {
  const sent = [];
  await page.route('**/api/lines/**', async (route) => {
    sent.push(route.request().postDataJSON());
    await new Promise((resolve) => { setTimeout(resolve, SLOW_REPLY_MS); });
    await route.continue();
  });
  return sent;
};

test('the whole way by keyboard ends with the price from the script', async () => {
  assert.equal(await focusedId(), 'lines');
  while (await focusedId() !== 'wiata-2-heightMm-3000') await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await page.waitForSelector('.sums');
  assert.equal(await total(), 'Netto 4 755,00 zł VAT 23% 1 093,65 zł Brutto 5 848,65 zł');
});

test('a half-typed number survives a redraw and is sent only when finished', async () => {
  const sent = await slowCorrections();
  await page.fill(quantity, '12');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Control+A');
  await page.keyboard.type('5');
  await page.waitForFunction(() => document.querySelector('.amount').textContent.startsWith('7'));
  assert.deepEqual([await focusedId(), await page.inputValue(width)], ['wiata-1-widthMm', '5']);

  await page.keyboard.type(',5');
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => document.querySelector('.amount').textContent.startsWith('10'));
  assert.deepEqual(sent, [{ field: 'quantity', value: 12 }, { field: 'widthMm', value: 5500 }]);
});

test('a click pressed before a redraw and released after it still counts', async () => {
  const sent = await slowCorrections();
  await page.fill(quantity, '12');
  const choice = await page.locator('#wiata-2-heightMm-3000').boundingBox();
  await page.mouse.move(choice.x + 5, choice.y + 5);
  await page.mouse.down();
  await page.waitForResponse('**/api/lines/wiata-1');
  await page.mouse.up();
  await page.waitForSelector('.sums');
  assert.deepEqual(sent.map(({ value }) => value), [12, 3000]);
});

test('leaving a field without a change sends nothing', async () => {
  const sent = await slowCorrections();
  await page.focus(quantity);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  assert.deepEqual(sent, []);
});

test('text that is no number keeps its warning when another field is saved', async () => {
  await page.fill(height, '2200mm');
  await page.fill(quantity, '7');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.words > :last-child').textContent.startsWith('84'));
  assert.equal(await page.inputValue(height), '2200mm');
  assert.equal(await page.getAttribute(height, 'aria-invalid'), 'true');
  assert.ok(await page.isVisible(`${height}-error`));
});

test('a correction that was not saved is reported in sight and stays reported', async () => {
  await page.setViewportSize(PHONE);
  let corrections = 0;
  await page.route('**/api/lines/**', (route) => (++corrections === 1 ? route.abort() : route.continue()));
  await page.fill('#wiata-2-quantity', '4');
  await page.fill('#wiata-2-widthMm', '6');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#wiata-2 blockquote') && document.querySelector('#wiata-2-widthMm').defaultValue === '6');

  assert.equal(await page.inputValue('#wiata-2-quantity'), '1');
  const notice = await page.locator('#notice').boundingBox();
  assert.ok(notice.height > 0 && notice.y >= 0 && notice.y + notice.height < PHONE.height, JSON.stringify(notice));

  await page.click('#notice button');
  assert.equal(await page.innerText('#notice'), '');
});

test('no focused field hides under the total', async () => {
  await page.setViewportSize(PHONE);
  await page.focus('#lines');
  for (let step = 0; step < 14 && await focusedId() !== 'show-missing'; step++) {
    await page.keyboard.press('Tab');
    const [bottom, barTop, id] = await page.evaluate(() => [
      document.activeElement.getBoundingClientRect().bottom,
      document.getElementById('bar').getBoundingClientRect().top,
      document.activeElement.id,
    ]);
    if (id !== 'show-missing') assert.ok(bottom <= barTop, `${id}: ${bottom} under ${barTop}`);
  }
});

test('"show what is missing" brings the choices into view', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.click('#show-missing');
  assert.equal(await focusedId(), 'wiata-2-heightMm-2500');
  const [choice, bar] = await Promise.all([
    page.locator('#wiata-2-heightMm-3000').boundingBox(),
    page.locator('#bar').boundingBox(),
  ]);
  assert.ok(choice.y + choice.height <= bar.y);
});

test('opening another enquiry moves the keyboard to its title', async () => {
  await page.focus('a[href="#zapytanie/ogrodek"]');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement.id === 'page-title');
  assert.equal(await page.innerText('#page-title'), 'Osłony ogródka na zimę');
});

test('the message is text: markup in it is shown, never run', async () => {
  await page.route('**/api/panel', async (route) => {
    const reply = await route.fetch();
    const panel = await reply.json();
    panel.enquiries[0].body = '<img src=x onerror="document.title=1"> 6 sztuk';
    await route.fulfill({ response: reply, json: panel });
  });
  await page.reload();
  await page.waitForSelector('.message');
  assert.equal(await page.locator('.message img').count(), 0);
  assert.match(await page.innerText('.message'), /<img src=x/);
});

test('installation the client did not mention is "not stated", not "no", and waits for an answer', async () => {
  const straw = '#slomiane-bele-1-installation';
  await page.goto(`${panel.address}/#zapytanie/slomiane-bele`);
  await page.waitForSelector(straw);
  assert.equal(await page.locator(`${straw} option:checked`).innerText(), 'nie podano');
  assert.equal(await page.innerText(`${straw}-issue`), 'Montaż: klient nie podał');
  await page.click('#show-missing');
  assert.equal(await focusedId(), 'slomiane-bele-1-installation-yes');

  await page.click(`${straw}-no`);
  await page.waitForSelector('.sums');
  assert.match(await total(), /^Netto 6 480,00/);
  await page.selectOption(straw, 'yes');
  await page.waitForFunction(() => document.querySelector('#bar-text').textContent.includes('840,00'));
  assert.match(await total(), /^Netto 6 840,00/);
});
