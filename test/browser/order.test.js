import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { focusedId, isFocusInSight, openPanelBeforeEach, tabTo } from './panel.js';

const PHONE = { width: 390, height: 600 };
const SAMPLE_ORDER = 44;

const panel = openPanelBeforeEach();
let page;
beforeEach(() => { ({ page } = panel); });

const press = async (id, key = 'Enter') => {
  await tabTo(page, id);
  assert.ok(await isFocusInSight(page), `${id} is under a bar or off the screen`);
  await page.keyboard.press(key);
};

const dayAfter = (daysAway) => new Date(Date.now() + daysAway * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

// The same typed either way round, because the browser decides whether the day or the month comes first.
const TYPED_DAY = `${new Date().getFullYear() + 1}-06-06`;
const TYPED_DIGITS = `0606${TYPED_DAY.slice(0, 4)}`;

const historyText = async () => (await page.innerText('.history')).replace(/\s+/g, ' ');

for (const size of [PHONE, { width: 1280, height: 800 }]) {
  test(`from the message to "Zamontowane" with the keyboard only, ${size.width} px wide`, async () => {
    await page.setViewportSize(size);
    await press('read-enquiry');
    await page.waitForSelector('#wiata-1-quantity');
    await tabTo(page, 'wiata-1-quantity');
    assert.ok(await isFocusInSight(page), 'quantity');
    await page.keyboard.press('Control+A');
    await page.keyboard.type('12');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#wiata-1-quantity').defaultValue === '12');
    await press('wiata-2-heightMm-3000');
    await page.waitForSelector('#prepare-quote');
    await press('prepare-quote');
    await page.waitForSelector('#see-as-owner');
    await press('see-as-owner');
    await page.waitForSelector('#approve-quote');
    await press('approve-quote');
    await page.waitForSelector('#send-quote');
    assert.ok(await isFocusInSight(page), 'after the approval');
    await press('send-quote');
    await page.waitForSelector('#accept-quote');
    await press('accept-quote');
    await page.waitForSelector('#answer-given');
    await press('show-order');
    await page.waitForSelector('#order-day');

    await tabTo(page, 'order-day');
    assert.ok(await isFocusInSight(page), 'day');
    await page.keyboard.type(TYPED_DIGITS);
    assert.equal(await page.inputValue('#order-day'), TYPED_DAY);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !/Bez terminu/.test(document.querySelector('#saved-day').textContent));
    for (const stage of ['inSewing', 'ready', 'done']) {
      await press(`move-46-${stage}`);
      await page.waitForSelector(`.facts .is-${stage}`);
      assert.equal(await focusedId(page), 'order-stage');
      assert.ok(await isFocusInSight(page), stage);
    }
    const history = await historyText();
    assert.match(history, /Biuro Pozycja 1, liczba sztuk: odczytano 6, poprawiono na 12/);
    assert.match(history, /Biuro Pozycja 2, wysokość: było puste, wpisano 3 m/);
    assert.match(history, /Klient Przyjęto ofertę nr 46, powstało zlecenie .*Ustawiono termin.*było „Gotowe”, jest „Zamontowane”$/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  });
}

test('?start=zlecenia opens the orders with the new enquiry on top, and a refresh stays there', async () => {
  await page.goto(`${panel.address}/?start=zlecenia`);
  await page.waitForSelector('.order-row');
  assert.equal(await page.innerText('.unread a'), 'Plandeki na wiatę');
  const [unread, firstOrder] = await Promise.all([page.locator('.unread').first().boundingBox(), page.locator('.order-row').first().boundingBox()]);
  assert.ok(unread.y < firstOrder.y);
  assert.equal(new URL(page.url()).search, '');

  await page.click('.unread a');
  await page.waitForSelector('#read-enquiry');
  await page.reload();
  await page.waitForSelector('#read-enquiry');
});

test('?start=zapytanie opens the unread enquiry, on a phone too', async () => {
  await page.setViewportSize(PHONE);
  await page.goto(`${panel.address}/?start=zapytanie`);
  await page.waitForSelector('#read-enquiry');
  assert.ok(await page.isVisible('#read-enquiry'));
  await page.goto(`${panel.address}/?start=nonsense`);
  await page.waitForSelector('#read-enquiry');
});

test('an address that already names a screen wins over ?start=, which leaves the address anyway', async () => {
  await page.goto(`${panel.address}/?start=zlecenia#zapytanie/naczepa`);
  await page.waitForSelector('#naczepa-1-quantity');
  assert.equal(page.url(), `${panel.address}/#zapytanie/naczepa`);
});

test('a returning visitor whose copy expired still gets to the start the link asked for', async () => {
  const cookie = { name: '__Host-panel', value: `${'f'.repeat(64)}.${'0'.repeat(64)}`, url: panel.address.replace('http:', 'https:'), secure: true };
  await page.context().addCookies([cookie]);
  await page.goto(`${panel.address}/?start=zlecenia`);
  await page.click('#notice button');
  await page.waitForSelector('.order-row');
  assert.equal(page.url(), `${panel.address}/#zlecenia`);
});

test('a phone shows where the moved order went', async () => {
  await page.setViewportSize(PHONE);
  await page.goto(`${panel.address}/#zlecenia`);
  await page.click(`#move-${SAMPLE_ORDER}`);
  await page.click(`#move-${SAMPLE_ORDER}-done`);
  await page.waitForSelector('.is-moved');
  const row = await page.locator(`#order-${SAMPLE_ORDER}`).boundingBox();
  assert.ok(row.y >= 0 && row.y + row.height <= PHONE.height, JSON.stringify(row));
});

test('moving an order on the list takes it to the other stage and keeps the keyboard on it', async () => {
  await page.click('#section-orders');
  await page.waitForSelector('.order-row');
  assert.equal(await focusedId(page), 'page-title');
  await press(`move-${SAMPLE_ORDER}`);
  await press(`move-${SAMPLE_ORDER}-ready`);
  const groupOf = () => page.locator(`section:has(#move-${SAMPLE_ORDER}) h2`).innerText();
  await page.waitForFunction((id) => document.getElementById(id).closest('section').textContent.startsWith('Gotowe'), `move-${SAMPLE_ORDER}`);
  assert.match(await groupOf(), /^Gotowe\s*2$/);
  assert.equal(await focusedId(page), `move-${SAMPLE_ORDER}`);
  assert.match(await page.innerText('.stages section'), /Nie ma tu żadnego zlecenia/);
});

test('an order the customer collects is never called installed', async () => {
  await page.goto(`${panel.address}/#zlecenie/42`);
  await page.waitForSelector('#order-day');
  assert.match(await page.innerText('.facts'), /Termin odbioru/);
  assert.match(await page.innerText('#saved-day'), /po terminie/);
  assert.equal(await page.innerText('#move-42-done'), 'Odebrane');
  assert.doesNotMatch(await page.innerText('.facts'), /[Mm]onta|Zamontowane/);
});

test('a date waiting for its button survives a redraw, and a saved day can be taken off', async () => {
  await page.goto(`${panel.address}/#zlecenie/${SAMPLE_ORDER}`);
  await page.waitForSelector('#order-day');
  const saved = await page.innerText('#saved-day');
  await page.fill('#order-day', dayAfter(20));
  assert.ok(await page.isVisible('#unsaved-day'));
  await page.click(`#move-${SAMPLE_ORDER}-ready`);
  await page.waitForSelector('.facts .is-ready');
  assert.deepEqual([await page.inputValue('#order-day'), await page.innerText('#saved-day')], [dayAfter(20), saved]);
  assert.ok(await page.isVisible('#unsaved-day'));

  await page.click('#remove-day');
  await page.waitForFunction(() => document.querySelector('#saved-day').textContent === 'Bez terminu');
  assert.deepEqual([await focusedId(page), await page.locator('#remove-day').count()], ['order-day', 0]);
  assert.match(await historyText(), /Usunięto termin: /);
});

test('"start again" asks first, and only "yes" brings the sample data back', async () => {
  assert.equal(await page.isVisible('#start-again'), false);
  await page.goto(`${panel.address}/#zlecenie/${SAMPLE_ORDER}`);
  await page.click(`#move-${SAMPLE_ORDER}-done`);
  await page.waitForSelector('.facts .is-done');

  await press('start-again');
  assert.equal(await page.innerText('#confirm-start-again'), 'Usuń i zacznij od nowa');
  assert.equal(await focusedId(page), 'keep-copy');
  await page.keyboard.press('Escape');
  assert.equal(await focusedId(page), 'start-again');
  assert.ok(await page.isVisible('.facts .is-done'));

  await page.click('#start-again');
  await page.click('#confirm-start-again');
  await page.waitForSelector('#read-enquiry');
  assert.equal(await focusedId(page), 'page-title');
  assert.equal(await page.isVisible('#start-again'), false);
  await page.goto(`${panel.address}/#zlecenie/${SAMPLE_ORDER}`);
  await page.waitForSelector('.facts .is-toSew');
});

test('pressing "start again" twice while the copy is being deleted leaves a working page', async () => {
  await page.goto(`${panel.address}/#zlecenie/${SAMPLE_ORDER}`);
  await page.click(`#move-${SAMPLE_ORDER}-done`);
  await page.waitForSelector('.facts .is-done');
  const { promise: secondPress, resolve: release } = Promise.withResolvers();
  await page.route('**/api/start-over', async (route) => {
    await secondPress;
    await route.continue();
  });
  await page.click('#start-again');
  await page.click('#confirm-start-again');
  await page.locator('#start-again').evaluate((button) => button.click());
  release();
  await page.waitForSelector('#read-enquiry');
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await page.click('#read-enquiry');
  await page.waitForSelector('.enquiry-line');
  assert.ok(await page.isEnabled('#start-again'));
});
