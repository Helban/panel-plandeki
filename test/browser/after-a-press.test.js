import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { focusedId, openPanelBeforeEach } from './panel.js';

const panel = openPanelBeforeEach();
let page;
beforeEach(() => { ({ page } = panel); });

const SAMPLE_ORDER = 44;
const PHONE = { width: 390, height: 844 };
const DESKTOPS = [{ width: 1366, height: 768 }, { width: 1920, height: 1080 }];

const middleOf = async (selector) => {
  const { x, y, width, height } = await page.locator(selector).boundingBox();
  return [x + width / 2, y + height / 2];
};

const showAsCrew = async () => {
  await page.click('#role-crew');
  await page.click(`#open-${SAMPLE_ORDER}`);
  await page.waitForSelector('.crew-day');
};

for (const size of [PHONE, { width: 390, height: 664 }, { width: 360, height: 640 }, { width: 320, height: 568 }]) {
  test(`what was read from the message is on the first screen of ${size.width} x ${size.height}`, async () => {
    await page.setViewportSize(size);
    await page.click('#read-enquiry');
    await page.waitForFunction(() => {
      const sheet = document.querySelector('.drawing polygon')?.getBoundingClientRect();
      return sheet && sheet.top >= 0 && sheet.bottom <= document.getElementById('bar').getBoundingClientRect().top;
    });
    assert.equal(await focusedId(page), 'lines');
  });
}

test('on a big screen the message stays where it was, above what was read from it', async () => {
  await page.setViewportSize(DESKTOPS[1]);
  await page.click('#read-enquiry');
  await page.waitForSelector('.enquiry-line');
  assert.equal(await page.evaluate(() => window.scrollY), 0);
});

for (const size of [PHONE, ...DESKTOPS]) {
  test(`a second press in the same place after reading leads nowhere else, ${size.width} px wide`, async () => {
    await page.setViewportSize(size);
    const place = await middleOf('#read-enquiry');
    await page.mouse.click(...place);
    await page.waitForSelector('.enquiry-line');
    await page.mouse.click(...place);
    assert.equal(await page.isVisible('#message-text'), false);
    assert.equal(await page.locator('.enquiry-line').count(), 2);
  });

  test(`a second press in the same place does not take the crew's order back, ${size.width} px wide`, async () => {
    await page.setViewportSize(size);
    await showAsCrew();
    const place = await middleOf(`#move-${SAMPLE_ORDER}-inSewing`);
    await page.mouse.click(...place);
    await page.waitForSelector('#order-stage .is-inSewing');
    await page.mouse.click(...place);
    await page.reload();
    assert.equal(await page.innerText('#order-stage'), 'W szyciu');
  });
}

test('"show what is missing" answers also where nothing has to move', async () => {
  await page.setViewportSize(DESKTOPS[1]);
  await page.click('#read-enquiry');
  await page.click('#show-missing');
  const ring = await page.locator('.issue-row').first().evaluate((row) => getComputedStyle(row).outlineStyle);
  assert.equal(ring, 'solid');
});

test('the first stop of the keyboard jumps over the lists', async () => {
  await page.keyboard.press('Tab');
  assert.equal(await focusedId(page), 'skip-to-page');
  await page.keyboard.press('Enter');
  assert.equal(await focusedId(page), 'page-title');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  assert.equal(await focusedId(page), 'read-enquiry');
});

test('every screen has a name in the tab, and the list on a phone has a heading', async () => {
  assert.equal(await page.title(), 'Plandeki Wichura, panel zamówień');
  await page.click(`#section-orders`);
  await page.waitForFunction(() => document.title === 'Zlecenia, Plandeki Wichura');
  await page.click(`#open-${SAMPLE_ORDER}`);
  await page.waitForFunction(() => document.title === 'Osłony na taras, Plandeki Wichura');
  await page.click('#role-owner');
  await page.click('#section-today');
  await page.click('#today-late');
  await page.waitForFunction(() => document.title === 'Zlecenia po terminie, Plandeki Wichura');
  await page.setViewportSize(PHONE);
  await page.goto(`${panel.address}/#zapytania`);
  await page.waitForFunction(() => document.title === 'Zapytania, Plandeki Wichura');
  assert.deepEqual(await page.getByRole('heading', { level: 1 }).allInnerTexts(), ['Zapytania']);
});

test('an order without a day shows what the customer asked for, to the crew too', async () => {
  await page.click('#read-enquiry');
  await page.click('#wiata-2-heightMm-3000');
  await page.click('#prepare-quote');
  await page.click('#send-quote');
  await page.click('#accept-quote');
  await page.click('.answer .button');
  const WISH = 'Bez terminu. Klient prosi: „najlepiej w ciągu trzech tygodni”';
  assert.equal(await page.innerText('#saved-day'), WISH);
  await page.click('#role-crew');
  await page.waitForSelector('.crew-day');
  assert.ok((await page.innerText('.crew-day')).endsWith(WISH));

  await page.click('#role-office');
  await page.fill('#order-day', '2027-06-06');
  await page.click('#save-day');
  await page.waitForSelector('#remove-day');
  assert.doesNotMatch(await page.innerText('#saved-day'), /Klient prosi/);
});

test('after the "no" of a customer the quote leads back to its lines', async () => {
  await page.goto(`${panel.address}/#zapytanie/ogrodek`);
  await page.click('#prepare-quote');
  await page.click('#send-quote');
  await page.click('#reject-quote');
  await page.click('#demo-bar a');
  await page.waitForSelector('#quote-state');
  await page.click('#bar-actions .primary');
  await page.waitForSelector('#ogrodek-1-quantity');
});

/** How far things have moved on their own since the page was opened, the way browsers count it. */
const shiftOf = (page) => page.evaluate(() => new Promise((resolve) => {
  let shift = 0;
  new PerformanceObserver((list) => { for (const { value } of list.getEntries()) shift += value; }).observe({ type: 'layout-shift', buffered: true });
  setTimeout(() => resolve(shift), 300);
}));

test('nothing jumps while the panel or a quote is loading on a phone', async () => {
  await page.setViewportSize(PHONE);
  await page.goto(`${panel.address}/#zapytanie/ogrodek`);
  await page.click('#prepare-quote');
  await page.click('#send-quote');
  await page.waitForSelector('#accept-quote');
  const quoteAddress = page.url();
  await page.route('**/api/**', async (route) => {
    await new Promise((resolve) => { setTimeout(resolve, 400); });
    await route.continue();
  });
  for (const [address, sign] of [[quoteAddress, '#accept-quote'], [`${panel.address}/`, '#page-title']]) {
    await page.goto('about:blank');
    await page.goto(address);
    assert.ok(await page.isVisible('#loading'), address);
    await page.waitForSelector(sign);
    const shift = await shiftOf(page);
    assert.ok(shift < 0.02, `${address}: ${shift}`);
    assert.equal(await page.isVisible('#loading'), false);
  }
});

test('a panel that cannot be loaded says so', async () => {
  await page.route('**/api/panel', (route) => route.abort());
  await page.reload();
  await page.waitForSelector('#notice p');
  assert.match(await page.innerText('#notice'), /Panel chwilowo nie odpowiada/);
});
