import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { focusedId, isFocusInSight, openPanelBeforeEach, tabTo } from './panel.js';

const PHONE = { width: 390, height: 700 };
const SAMPLE_ORDER = 44;
const WAITING_SAMPLE = 45;

const panel = openPanelBeforeEach();
let page;
beforeEach(() => { ({ page } = panel); });

const open = async (hash, selector) => {
  await page.goto(`${panel.address}/${hash}`);
  await page.waitForSelector(selector);
};

const switchTo = async (role) => {
  await page.click(`#role-${role}`);
  await page.waitForSelector(`#role-${role}[aria-pressed=true]`);
};

test('the switch says that it stands in for signing in', async () => {
  assert.match(await page.innerText('.role-area'), /zastępuje logowanie.*każdy loguje się na swoje konto/);
  assert.deepEqual(await page.locator('#roles [aria-pressed=true]').allInnerTexts(), ['Biuro']);
});

test('on a phone the crew finishes an order with big buttons and sees no money anywhere', async () => {
  await page.setViewportSize(PHONE);
  await switchTo('crew');
  await page.waitForSelector('.order-row');
  assert.match(await page.innerText('#order-44'), /Rynek Zmyślony 4/);
  await page.click(`#order-${SAMPLE_ORDER} .subject`);
  for (const stage of ['inSewing', 'ready', 'done']) {
    const next = page.locator('.stage-choices .is-next');
    assert.equal(await next.getAttribute('id'), `move-${SAMPLE_ORDER}-${stage}`);
    const { height, width } = await next.boundingBox();
    assert.ok(height >= 56 && width >= PHONE.width * 0.4, `${width} x ${height}`);
    await next.click();
    await page.waitForSelector(`#order-stage .is-${stage}`);
    assert.equal(await focusedId(page), 'order-stage');
  }
  assert.equal(await page.locator('.stage-choices .is-next').count(), 0);
  assert.equal(await page.locator('.drawing').count(), 1);
  const text = await page.innerText('body');
  assert.match(text, /5 × 2,5\sm/);
  assert.match(text, /Z montażem/);
  assert.doesNotMatch(text, /zł|[Nn]etto|cen[ay]|undefined|NaN/);
});

for (const size of [PHONE, { width: 360, height: 640 }, { width: 320, height: 568 }]) {
  test(`the first screen of a ${size.width} x ${size.height} phone shows the crew when, where and what to press`, async () => {
    await page.setViewportSize(size);
    await open(`#zlecenie/${SAMPLE_ORDER}`, '#order-day');
    await switchTo('crew');
    const { y, height } = await page.locator('.stage-choices .is-next').boundingBox();
    assert.ok(y + height <= size.height, String(y + height));
  });
}

test('the crew stays among the orders whatever the address says, and the office comes back to where it was', async () => {
  await open('#zapytanie/ogrodek', '#ogrodek-1-quantity');
  await switchTo('crew');
  await page.waitForSelector('.order-row');
  assert.equal(await page.locator('#sections a, #list a').count(), 0);
  assert.equal(await page.isVisible('#list'), false);
  await page.click('#bell');
  await page.waitForSelector('.history');
  assert.deepEqual(await page.locator('#sections a').allInnerTexts(), ['Zlecenia']);
  await page.goBack();
  await switchTo('office');
  await page.waitForSelector('#ogrodek-1-quantity');
});

test('the owner finds the waiting quote by the bell and approves it', async () => {
  await switchTo('owner');
  await page.waitForFunction(() => document.getElementById('bell-count').textContent === '1');
  await page.click('#bell');
  await page.waitForSelector('.history .is-new');
  await page.waitForFunction(() => document.getElementById('bell-count').textContent === '');
  assert.equal(await page.locator('.history li.is-new').count(), 1, 'still marked while the person is looking');
  assert.match(await page.innerText('.history li.is-new'), /Biuro\s+Osłony rampy\s+Przygotowano ofertę nr\s45 i przekazano właścicielce do zgody/);

  await page.click('.history li.is-new a');
  await page.click('#approve-quote');
  await page.waitForSelector('#send-quote');
  assert.equal(await focusedId(page), 'quote-state');
  assert.match(await page.innerText('#quote-state'), /Właścicielka zgodziła się/);
  await switchTo('office');
  await page.click('#bell');
  assert.match(await page.innerText('.history li.is-new >> nth=0'), /Właścicielka\s+Osłony rampy\s+Zatwierdzono/);
});

test('the office sees who has to decide and can only show it as the owner', async () => {
  await open(`#oferta/${WAITING_SAMPLE}`, '#see-as-owner');
  assert.equal(await page.locator('#approve-quote, #send-quote, #customer-link').count(), 0);
  assert.match(await page.innerText('#quote-state'), /Czeka na zgodę\s+Oferty powyżej 5\s000 zł netto/);
  await tabTo(page, 'see-as-owner');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#approve-quote');
  assert.equal(await focusedId(page), 'page-title', 'a key held a moment too long must not approve anything');
  assert.ok(await isFocusInSight(page));
});

test('an enquiry changed by the owner goes in as the office, and the form says so', async () => {
  await switchTo('owner');
  await open('#nowe-zapytanie', '#message-text');
  assert.match(await page.innerText('#compose-role'), /rola zmieni się na „Biuro”/);
  await page.fill('#message-text', 'Prosimy o plandekę');
  await page.click('#type-by-hand');
  await page.waitForSelector('#nowe-1-1-quantity');
  assert.equal(await page.getAttribute('#role-office', 'aria-pressed'), 'true');
  await open('#nowe-zapytanie', '#message-text');
  assert.equal(await page.isVisible('#compose-role'), false);
});

test('a link to one of the two starts opens the office again after a visit that ended as the crew', async () => {
  await switchTo('crew');
  await open('?start=zapytanie', '#read-enquiry');
  assert.equal(await page.getAttribute('#role-office', 'aria-pressed'), 'true');
});

test('a tab left open as the office shows the real role instead of acting in it', async () => {
  await open('#zapytanie/ogrodek', '#ogrodek-1-quantity');
  await page.fill('#ogrodek-1-quantity', '3');
  await page.keyboard.press('Enter');
  const other = await page.context().newPage();
  await other.goto(panel.address);
  await other.click('#role-crew');
  await other.waitForSelector('.order-row');
  await page.click('#prepare-quote');
  await page.waitForSelector('#notice p');
  assert.match(await page.innerText('#notice'), /Rolę zmieniono w innej karcie/);
  assert.equal(await page.getAttribute('#role-crew', 'aria-pressed'), 'true');
  assert.equal(await page.locator('.order-row').count(), 4);
});

test('"start again" pressed by the crew brings the office and its first enquiry back', async () => {
  await switchTo('crew');
  await page.click('#start-again');
  await page.click('#confirm-start-again');
  await page.waitForSelector('#read-enquiry');
  assert.equal(await page.isVisible('#start-again'), false);
});

test('a start link still opens something when the copy takes no more changes', async () => {
  await switchTo('crew');
  await page.route('**/api/role', (route) => route.fulfill({ status: 422, json: { error: 'tooManyChanges' } }));
  await open('?start=zapytanie', '.order-row');
  assert.ok(await page.isVisible('#start-again'));
});

test('somebody only looking around has a quiet bell and still finds the new message behind it', async () => {
  for (const visit of ['first', 'after a refresh']) {
    assert.equal(await page.innerText('#bell-count'), '', visit);
    await page.click('#bell');
    await page.waitForSelector('.history');
    assert.match(await page.innerText('.history li >> nth=0'), /Przyszło zapytanie/);
    assert.equal(await page.locator('.history .is-new').count(), 0);
    await page.reload();
    await page.waitForSelector('.history');
  }
  assert.equal(await page.isVisible('#start-again'), false, 'looking creates no copy');
});

test('the next click after a switch of the role is not refused on a slow connection', async () => {
  await page.route('**/api/role', async (route) => {
    const reply = await route.fetch();
    await clicked;
    await route.fulfill({ response: reply });
  });
  const { promise: clicked, resolve: release } = Promise.withResolvers();
  await page.click('#role-owner');
  await page.click('#read-enquiry');
  release();
  await page.waitForSelector('#wiata-1-quantity');
  assert.equal(await page.innerText('#notice'), '');
  assert.equal(await page.getAttribute('#role-owner', 'aria-pressed'), 'true');
});

test('a click that began while the page still showed the office is not done as the owner', async () => {
  await open('#zapytanie/ogrodek', '#prepare-quote');
  await page.fill('#ogrodek-1-quantity', '3');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#start-again:visible');
  await page.locator('#prepare-quote').hover();
  await page.mouse.down();
  const other = await page.context().newPage();
  await other.goto(panel.address);
  await other.click('#role-owner');
  await other.waitForSelector('#role-owner[aria-pressed=true]');
  const refreshed = page.waitForResponse('**/api/panel');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await (await refreshed).finished();
  await page.mouse.up();
  await page.waitForSelector('#notice p');
  assert.match(await page.innerText('#notice'), /Rolę zmieniono w innej karcie/);
  assert.equal(await page.locator('#send-quote').count(), 0);
});

test('the crew is told on a phone too that the company is invented', async () => {
  await page.setViewportSize(PHONE);
  await switchTo('crew');
  assert.ok(await page.isVisible('.about'));
  assert.match(await page.innerText('.about'), /^Firma jest zmyślona, panel działa\.$/);
});
