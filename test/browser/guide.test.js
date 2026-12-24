import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { modelReply, readingOf, tarpaulin } from '../worker/stand-ins.js';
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
    await waitForStep('Przekaż ofertę');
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
    assert.ok(await page.isVisible('.is-current .guide-title'), 'a step taken elsewhere is told in full');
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
  await page.click('#read-enquiry');
  await waitForStep('Uzupełnij');
  assert.equal(await page.isVisible('#roles'), false);
  await page.click('#wiata-2-heightMm-3000');
  await waitForStep('Przekaż ofertę');
  assert.equal(await page.isVisible('#roles'), false);
  await page.reload();
  await page.waitForSelector('#start-again:visible');
  await page.click('#start-again');
  await page.click('#confirm-start-again');
  await page.waitForSelector('#read-enquiry');
  await acceptQuote();
  assert.ok(await page.isVisible('#roles'));
  assert.match(await page.innerText('.role-area'), /zastępuje logowanie/);
  await page.click('#start-again');
  await page.click('#confirm-start-again');
  await page.waitForSelector('#read-enquiry');
  assert.equal(await currentTitle(), 'Odczytaj maila od klienta');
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
  await page.locator('.is-current', { hasText: 'Naciśnij „Zobacz jako właścicielka”' }).waitFor();
  await page.click('#see-as-owner');
  await page.waitForSelector('#approve-quote');
  await page.locator('.is-current', { hasText: 'Naciśnij „Zatwierdź ofertę”' }).waitFor();
  assert.ok(await page.isVisible('#roles'));
});

test('from the crew a step of the office is one press away', async () => {
  await page.goto(`${panel.address}/?start=zlecenia`);
  await page.click('#role-crew');
  await page.waitForSelector('#guide-as-office');
  assert.match(await page.innerText('.is-current'), /Ten krok robi biuro/);
  await page.click('#guide-as-office');
  await page.waitForSelector('#read-enquiry');
  assert.equal(await page.getAttribute('#role-office', 'aria-pressed'), 'true');
});

test('closed steps stay closed after a refresh, show the roles, and come back when asked', async () => {
  await tabTo(page, 'guide-close');
  assert.ok(await isFocusInSight(page));
  await page.keyboard.press('Enter');
  assert.equal(await focusedId(page), 'page-title', 'a key held a moment too long must not open them again');
  await page.reload();
  await page.waitForSelector('#read-enquiry');
  assert.deepEqual([await page.isVisible('#guide'), await page.isVisible('#roles')], [false, true]);
  await page.click('#guide-open');
  assert.equal(await currentTitle(), 'Odczytaj maila od klienta');
  assert.equal(await focusedId(page), 'guide-close');
});

test('a browser that keeps nothing still shows and closes the steps', async () => {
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

for (const size of [PHONE, { width: 360, height: 640 }]) {
  test(`the first screen of a ${size.width} x ${size.height} phone shows what this is, what to do, and the button to press`, async () => {
    await page.setViewportSize(size);
    const { y, height } = await page.locator('#read-enquiry').boundingBox();
    assert.ok(y + height <= size.height, String(y + height));
    assert.match(await page.innerText('.about'), /Klient pisze maila, a z niego powstaje oferta i zlecenie/);
  });
}

test('a tablet is told what this is too', async () => {
  await page.setViewportSize({ width: 1024, height: 768 });
  assert.match(await page.innerText('.about'), /Klient pisze maila/);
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

/** Every button a step names has to be on the screen, or the step gives a way to where it is. */
const assertStepCanBeDone = async (where) => {
  const step = page.locator('.is-current');
  const words = await step.innerText();
  assert.doesNotMatch(words, /undefined/, where);
  if (await step.locator('a, button').count() > 0) return;
  for (const [, label] of words.matchAll(/„([^”]+)”/g)) {
    assert.ok(await page.locator('main :is(button, a, summary):visible', { hasText: label }).count() > 0, `${where}: „${label}” is not there`);
  }
};

const pricedWiata = async (pieces = 6) => {
  await page.click('#read-enquiry');
  await page.fill('#wiata-1-quantity', String(pieces));
  await page.keyboard.press('Enter');
  await page.click('#wiata-2-heightMm-3000');
  await page.waitForSelector('#prepare-quote');
};

test('whatever state the quote is in and wherever it is looked at, the step names only what can be pressed there', async () => {
  const everywhere = async (state) => {
    for (const hash of ['#zapytanie/wiata', '#oferta/46', '#zlecenia', '#zapytania', '#powiadomienia', '#klient/siedem-sekow']) {
      await page.goto(`${panel.address}/${hash}`);
      await page.waitForFunction((name) => location.hash === name && document.querySelector('.is-current'), hash);
      await assertStepCanBeDone(`${state}, ${hash}`);
    }
  };
  await pricedWiata(12);
  await everywhere('priced');
  await page.goto(`${panel.address}/#zapytanie/wiata`);
  await page.click('#prepare-quote');
  await page.waitForSelector('#see-as-owner');
  await everywhere('waiting, office');
  await page.goto(`${panel.address}/#oferta/46`);
  await page.click('#see-as-owner');
  await page.waitForSelector('#approve-quote');
  await everywhere('waiting, owner');
  await page.goto(`${panel.address}/#oferta/46`);
  await page.click('#approve-quote');
  await page.waitForSelector('#send-quote');
  await everywhere('draft');
  await page.goto(`${panel.address}/#oferta/46`);
  await page.click('#send-quote');
  await page.waitForSelector('#accept-quote');
  await page.goto(panel.address);
  await page.waitForSelector('.is-current');
  await everywhere('sent');
  await page.goto(`${panel.address}/#oferta/46`);
  await page.click('#withdraw-quote');
  await page.waitForSelector('#prepare-quote');
  await everywhere('withdrawn');
  await page.goto(`${panel.address}/#zapytanie/wiata`);
  await page.locator('.is-current', { hasText: 'Naciśnij „Przygotuj ofertę”' }).waitFor();
});

test('from the crew the step about a waiting quote leads to that quote', async () => {
  await pricedWiata(12);
  await page.click('#prepare-quote');
  await page.click('#see-as-owner');
  await page.click('#role-crew');
  await page.waitForSelector('#guide-as-office');
  await page.click('#guide-as-office');
  await page.waitForSelector('#see-as-owner');
});

const paste = async (reply) => {
  await page.route('https://challenges.cloudflare.com/**', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: "window.turnstile = { render: (area, { callback }) => { setTimeout(() => callback('human')); return 'widget'; }, remove() {} };",
  }));
  panel.standIns.replies.anthropic = () => reply;
  await page.goto(`${panel.address}/#nowe-zapytanie`);
  await page.fill('#message-text', 'Proszę o śruby M8, 200 szt.');
  await page.click('#read-message');
  await page.waitForSelector('#lines');
};

test('a message from another trade, or an empty one, does not hold the visitor up', async () => {
  const screw = { ...tarpaulin, name: 'Śruba M8', catalogueCode: 'BRAK', quantity: 200, width: null, height: null };
  for (const reply of [modelReply(readingOf([screw])), modelReply(readingOf([]))]) {
    await paste(reply);
    assert.equal(await currentTitle(), 'Odczytaj maila od klienta');
    await page.click('.is-current a');
    await page.waitForSelector('#read-enquiry');
    assert.match(await page.innerText('.is-current'), /Naciśnij „Odczytaj zapytanie”/);
  }
});

test('after a failed reading the steps go along to the sample', async () => {
  await paste({ status: 529, body: {} });
  await assertStepCanBeDone('empty form');
  await page.click('#reading-news a');
  await page.waitForSelector('#read-enquiry');
  assert.match(await page.innerText('.is-current'), /Naciśnij „Odczytaj zapytanie”/);
});

test('a second enquiry after the whole way does not take the steps back', async () => {
  await acceptQuote();
  await page.goto(`${panel.address}/#zapytanie/slomiane-bele`);
  await page.waitForSelector('#slomiane-bele-1-quantity');
  assert.match(await currentTitle(), /oczami ekipy/);
});

test('a phone shows the step above a list of any length', async () => {
  await page.setViewportSize(PHONE);
  await page.goto(`${panel.address}/#zapytania`);
  await page.waitForSelector('.shows-list');
  const { y, height } = await page.locator('.is-current').boundingBox();
  assert.ok(y + height <= PHONE.height, String(y + height));
});

test('the way to the owner leaves the news for her to see', async () => {
  await acceptQuote();
  await page.click('#guide-as-crew');
  await page.click('.is-next');
  await page.waitForSelector('#guide-as-owner');
  await page.click('#bell');
  await page.waitForSelector('.history');
  await page.click('#guide-as-owner');
  await page.waitForSelector('.today');
  assert.equal(await page.innerText('#bell-count'), '3');
  await page.goBack();
  await page.waitForSelector('.history');
});

test('an old copy that expired still ends up among the orders with the roles', async () => {
  const cookie = { name: '__Host-panel', value: `${'f'.repeat(64)}.${'0'.repeat(64)}`, url: panel.address.replace('http:', 'https:'), secure: true };
  await page.context().addCookies([cookie]);
  await page.goto(`${panel.address}/?start=zlecenia`);
  await page.click('#notice button');
  await page.waitForSelector('.order-row');
  assert.ok(await page.isVisible('#roles'));
});

test('a screen reader hears the next step', async () => {
  await page.click('#read-enquiry');
  await waitForStep('Uzupełnij');
  assert.match(await page.locator('#guide-news').textContent(), /Uzupełnij to, czego klient nie podał/);
});
