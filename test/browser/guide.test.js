import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { focusedId, isFocusInSight, openPanelBeforeEach, tabTo } from './panel.js';

const WIDE = { width: 1440, height: 820 };
const PHONE = { width: 390, height: 660 };

const panel = openPanelBeforeEach({ hasGuide: true });
let page;
beforeEach(() => { ({ page } = panel); });

const currentTitle = () => page.locator('.is-current .guide-title').innerText();
const waitForStep = (title) => page.locator('.is-current .guide-title', { hasText: title }).waitFor({ state: 'attached' });

const acceptQuote = async () => {
  await page.click('#read-enquiry');
  await page.click('#wiata-2-heightMm-3000');
  await page.click('#prepare-quote');
  await page.click('#send-quote');
  await page.click('#accept-quote');
  await page.click('#show-order');
  await page.waitForSelector('#order-day');
};

for (const size of [WIDE, PHONE]) {
  test(`the steps alone lead through the whole demo, ${size.width} px wide`, async () => {
    await page.setViewportSize(size);
    assert.match(await page.innerText('.is-current .guide-hint'), /„Odczytaj zapytanie”/);
    await page.click('#read-enquiry');
    await waitForStep('Uzupełnij');
    assert.match(await page.innerText('.is-current'), /„Pokaż, czego brakuje” i wybierz 3 m/);
    await page.click('#show-missing');
    assert.equal(await focusedId(page), 'wiata-2-heightMm-2500');
    assert.ok(await isFocusInSight(page));
    await page.click('#wiata-2-heightMm-3000');
    await waitForStep('Wyślij ofertę');
    assert.match(await page.innerText('.is-current'), /„Przygotuj ofertę”/);
    await page.click('#prepare-quote');
    await page.locator('.is-current', { hasText: 'Przekaż i zobacz jako klient' }).waitFor();
    await page.click('#send-quote');
    await page.waitForSelector('#accept-quote');
    assert.match(await page.innerText('#demo-bar'), /Naciśnij „Przyjmuję ofertę”/);
    await page.click('#accept-quote');
    await page.click('#show-order');
    await waitForStep('oczami ekipy');
    await page.click('#guide-as-crew');
    await page.waitForSelector('.stage-choices');
    assert.match(await page.innerText('.is-current .guide-hint'), /Naciśnij „W szyciu”/);
    await page.click('.is-next');
    await waitForStep('oczami właścicielki');
    await page.click('#guide-as-owner');
    await page.waitForSelector('.today');
    await page.waitForSelector('#guide-ending');
    assert.match(await page.innerText('#guide'), /Odpisz na wiadomość, z której masz ten link/);
    await page.reload();
    await page.waitForSelector('#guide-ending');
  });
}

test('the roles appear with the step about them and then stay', async () => {
  assert.equal(await page.isVisible('#roles'), false);
  await acceptQuote();
  assert.ok(await page.isVisible('#roles'));
  assert.match(await page.innerText('.role-area'), /zastępuje logowanie/);
  await page.click('#start-again');
  await page.click('#confirm-start-again');
  await page.waitForSelector('#read-enquiry');
  assert.equal(await currentTitle(), 'Odczytaj mail od klienta');
  assert.ok(await page.isVisible('#roles'));
});

test('whoever comes to see the orders gets the roles at once, and a way to the first step', async () => {
  await page.goto(`${panel.address}/?start=zlecenia`);
  await page.waitForSelector('.order-row');
  assert.ok(await page.isVisible('#roles'));
  await page.click('.is-current a');
  await page.waitForSelector('#read-enquiry');
  assert.equal(await page.locator('.is-current a').count(), 0);
});

test('a big quote brings the roles before their step', async () => {
  await page.click('#read-enquiry');
  await page.fill('#wiata-1-quantity', '12');
  await page.keyboard.press('Enter');
  await page.click('#wiata-2-heightMm-3000');
  await page.click('#prepare-quote');
  await page.locator('.is-current', { hasText: 'najpierw zatwierdza właścicielka' }).waitFor();
  await page.click('#see-as-owner');
  await page.waitForSelector('#approve-quote');
  assert.ok(await page.isVisible('#roles'));
});

test('from the crew a step of the office is one press away', async () => {
  await page.goto(`${panel.address}/?start=zlecenia`);
  await page.click('#role-crew');
  await page.waitForSelector('#guide-as-office');
  await page.click('#guide-as-office');
  await page.waitForSelector('#read-enquiry');
  assert.equal(await page.getAttribute('#role-office', 'aria-pressed'), 'true');
});

test('closed steps stay closed after a refresh, show the roles, and come back when asked', async () => {
  await tabTo(page, 'guide-close');
  assert.ok(await isFocusInSight(page));
  await page.keyboard.press('Enter');
  assert.equal(await focusedId(page), 'guide-open');
  await page.reload();
  await page.waitForSelector('#read-enquiry');
  assert.deepEqual([await page.isVisible('#guide'), await page.isVisible('#roles')], [false, true]);
  await page.click('#guide-open');
  assert.equal(await currentTitle(), 'Odczytaj mail od klienta');
  assert.equal(await focusedId(page), 'guide-close');
});

test('a browser that keeps nothing still shows, closes and finishes the steps', async () => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('off', 'SecurityError'); } }));
  await page.reload();
  await page.waitForSelector('#guide-close');
  await page.click('#guide-close');
  assert.equal(await page.isVisible('#guide'), false);
  assert.ok(await page.isVisible('#roles'));
});

for (const size of [PHONE, { width: 360, height: 640 }]) {
  test(`with the steps open the crew still has the big button on the first screen of ${size.width} x ${size.height}`, async () => {
    await page.setViewportSize(size);
    await acceptQuote();
    await page.click('#guide-as-crew');
    await page.waitForSelector('.stage-choices');
    assert.ok(await page.isVisible('.guide-hint'));
    const bottom = await page.evaluate(() => { window.scrollTo(0, 0); return document.querySelector('.is-next').getBoundingClientRect().bottom; });
    assert.ok(bottom <= size.height, String(bottom));
  });
}

test('the first screen of a phone shows what this is, what to do, and the button to press', async () => {
  await page.setViewportSize(PHONE);
  const { y, height } = await page.locator('#read-enquiry').boundingBox();
  assert.ok(y + height <= PHONE.height, String(y + height));
  assert.match(await page.innerText('.about'), /Klient pisze maila, a z niego powstaje oferta i zlecenie/);
});

for (const width of [320, 390, 834, 1024, 1280, 1920]) {
  test(`nothing sticks out of a ${width} px wide screen with the steps open`, async () => {
    await page.setViewportSize({ width, height: 800 });
    const isKept = async (where) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), where);
    await isKept('start');
    await page.click('#read-enquiry');
    await page.waitForSelector('.enquiry-line');
    await isKept('lines');
    await page.goto(`${panel.address}/#zlecenia`);
    await page.waitForSelector('.order-row');
    await isKept('orders');
  });
}
