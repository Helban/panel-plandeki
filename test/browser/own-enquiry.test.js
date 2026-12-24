import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { modelReply, readingOf, tarpaulin } from '../worker/stand-ins.js';
import { focusedId, isFocusInSight, openPanelBeforeEach, tabTo } from './panel.js';

const PHONE = { width: 390, height: 700 };
// What the page needs of Turnstile. `answer` is the callback it calls back with.
const checkAnswering = (answer) => `window.turnstile = {
  render: (area, options) => { setTimeout(() => options['${answer}']?.('human'), 50); return 'widget'; },
  remove: () => {},
};`;

const panel = openPanelBeforeEach();
let page;
beforeEach(async () => {
  ({ page } = panel);
  panel.standIns.calls.anthropic.length = 0;
  panel.standIns.replies.anthropic = () => modelReply(readingOf([tarpaulin]));
  await useCheck('callback');
});

const useCheck = async (answer) => {
  await page.unroute('https://challenges.cloudflare.com/**');
  await page.route('https://challenges.cloudflare.com/**', (route) =>
    (answer ? route.fulfill({ contentType: 'text/javascript', body: checkAnswering(answer) }) : route.abort()));
};

const openVariant = async () => {
  await page.click('#read-enquiry');
  await page.click('#try-another');
  await page.waitForSelector('#message-text');
};

test('the whole way by keyboard: 6 becomes 12, is read live and has its own price', async () => {
  await page.setViewportSize(PHONE);
  await tabTo(page, 'read-enquiry');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#try-another');
  await tabTo(page, 'try-another');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#message-text');
  assert.equal(await focusedId(page), 'page-title');

  await tabTo(page, 'message-text');
  await page.keyboard.press('Control+A');
  await page.keyboard.type((await page.inputValue('#message-text')).replace('6 sztuk', '12 sztuk'));
  await tabTo(page, 'read-message');
  assert.ok(await isFocusInSight(page));
  await page.keyboard.press('Enter');
  await page.waitForSelector('#nowe-1-1-quantity');
  assert.equal(await page.inputValue('#nowe-1-1-quantity'), '12');
  assert.equal(await page.innerText('#page-title'), 'Plandeki na wiatę (kopia)');
  assert.equal(await focusedId(page), 'page-title');
  assert.match(await page.innerText('.lines-head'), /AI na żywo/);
  assert.match(await page.innerText('#bar-text'), /7\s920,00/);

  await page.goto(`${panel.address}/#zapytanie/wiata`);
  await page.waitForSelector('#wiata-1-quantity');
  assert.equal(await page.inputValue('#wiata-1-quantity'), '6');
});

test('a text on its way to be pasted survives a redraw and a look at another screen', async () => {
  await page.click('#new-enquiry');
  await page.fill('#message-text', 'Niedokończona wiadomość');
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await page.click('#section-orders');
  await page.waitForSelector('.stages');
  await page.goBack();
  await page.waitForSelector('#message-text');
  assert.equal(await page.inputValue('#message-text'), 'Niedokończona wiadomość');
});

test('one press while a message is being read is enough, and the buttons say they are busy', async () => {
  let finish;
  const held = new Promise((resolve) => { finish = resolve; });
  panel.standIns.replies.anthropic = async () => {
    await held;
    return modelReply(readingOf([tarpaulin]));
  };
  await page.click('#new-enquiry');
  await page.fill('#message-text', '12 sztuk 4 x 3 m');
  await page.click('#read-message');
  await page.waitForFunction(() => document.querySelector('.compose [role=status]').textContent.includes('Czytam'));
  await page.click('#read-message', { force: true });
  await page.click('#type-by-hand', { force: true });
  assert.equal(await page.getAttribute('#read-message', 'aria-disabled'), 'true');
  finish();
  await page.waitForSelector('#nowe-1-1-quantity');
  assert.equal(panel.standIns.calls.anthropic.length, 1);
  assert.equal(await page.locator('a[href^="#zapytanie/nowe-"]').count(), 1);
});

test('a second message typed while the first is being read stays where it is', async () => {
  let finish;
  const held = new Promise((resolve) => { finish = resolve; });
  panel.standIns.replies.anthropic = async () => {
    await held;
    return modelReply(readingOf([tarpaulin]));
  };
  await openVariant();
  await page.fill('#message-text', '12 sztuk 4 x 3 m');
  await page.click('#read-message');
  await page.waitForFunction(() => document.querySelector('.compose [role=status]').textContent.includes('Czytam'));
  await page.click('#new-enquiry');
  await page.fill('#message-text', 'Drugie zapytanie');
  finish();
  await page.waitForSelector('a[href="#zapytanie/nowe-1"]');
  assert.equal(new URL(page.url()).hash, '#nowe-zapytanie');
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await page.waitForLoadState('networkidle');
  assert.equal(await page.inputValue('#message-text'), 'Drugie zapytanie');
});

test('while the check waits for a click, the page asks for it instead of saying that it reads', async () => {
  await useCheck('no-answer-yet');
  await page.click('#new-enquiry');
  await page.fill('#message-text', '12 sztuk 4 x 3 m');
  await page.click('#read-message');
  await page.waitForFunction(() => document.querySelector('.compose [role=status]').textContent.includes('zaznacz je'));
  assert.equal(panel.standIns.calls.anthropic.length, 0);
});

for (const [situation, answer] of [['refuses the visitor', 'error-callback'], ['is blocked by the browser', null]]) {
  test(`when the check ${situation}, the text stays and typing by hand still works`, async () => {
    await useCheck(answer);
    await page.click('#new-enquiry');
    await page.fill('#message-text', 'Dwie plandeki 3 x 2 m');
    await page.click('#read-message');
    await page.waitForFunction(() => document.querySelector('#message-problem').textContent.includes('robotem'));
    assert.equal(await page.inputValue('#message-text'), 'Dwie plandeki 3 x 2 m');
    assert.equal(await page.getAttribute('#read-message', 'aria-disabled'), 'false');

    await page.click('#type-by-hand');
    await page.waitForSelector('#nowe-1-1-quantity');
    assert.equal(await page.innerText('.message'), 'Dwie plandeki 3 x 2 m');
  });
}

test('when the service fails, the message stays beside an empty form that leads to a quote', async () => {
  panel.standIns.replies.anthropic = () => ({ status: 529, body: { type: 'error', error: { type: 'overloaded_error', message: 'x' } } });
  await openVariant();
  await page.fill('#message-text', '2 sztuki 3 x 2 m');
  await page.click('#read-message');
  await page.waitForSelector('#reading-news');
  assert.match(await page.innerText('#reading-news'), /limit odczytów się skończył albo usługa nie odpowiada/);
  assert.equal(await page.innerText('.message'), '2 sztuki 3 x 2 m');
  assert.equal(await page.innerText('#nowe-1-1-widthMm-issue'), 'Uzupełnij: szerokość');

  for (const [field, typed] of [['quantity', '2'], ['widthMm', '3'], ['heightMm', '2']]) {
    await page.fill(`#nowe-1-1-${field}`, typed);
    await page.keyboard.press('Enter');
    await page.waitForFunction(([id, saved]) => document.getElementById(id).defaultValue === saved, [`nowe-1-1-${field}`, typed]);
  }
  await page.click('#nowe-1-1-installation-no');
  await page.click('#prepare-quote');
  await page.waitForSelector('#send-quote');
  assert.match(await page.innerText('#bar-text'), /540,00/);
});

test('the way to a sample leads to one that is still open, also after the first one has a quote', async () => {
  await page.click('#read-enquiry');
  await page.click('#wiata-2-heightMm-3000');
  await page.click('#prepare-quote');
  await page.waitForSelector('#send-quote');
  panel.standIns.replies.anthropic = () => ({ status: 529, body: { type: 'error', error: { type: 'overloaded_error', message: 'x' } } });
  await page.click('#new-enquiry');
  await page.fill('#message-text', '2 sztuki 3 x 2 m');
  await page.click('#read-message');
  await page.click('#reading-news a');
  await page.waitForFunction(() => document.querySelector('#page-title').textContent === 'Osłony ogródka na zimę');
  assert.ok(await page.isVisible('#ogrodek-1-quantity'));
});

test('things of another trade are listed and can be matched, removed and added to', async () => {
  const screw = { ...tarpaulin, name: 'Śruba M8 × 40', catalogueCode: 'BRAK', quantity: 200, width: null, height: null, color: '', eyeletSpacing: null, installation: null, sourceText: 'śruby 200 szt.' };
  panel.standIns.replies.anthropic = () => modelReply(readingOf([screw, { ...screw, name: 'Drut', quantity: 25, quantityUnit: 'kg' }]));
  await page.click('#new-enquiry');
  await page.fill('#message-text', 'śruby 200 szt., drut 25 kg');
  await page.click('#read-message');
  await page.waitForSelector('#reading-news');
  assert.match(await page.innerText('#reading-news'), /U Ciebie byłby tu Twój cennik/);
  assert.equal(await page.locator('.drawing').count(), 0);
  assert.match(await page.innerText('#nowe-1-2'), /Ilość, kg/);
  assert.doesNotMatch(await page.innerText('#nowe-1'.concat('-1')), /oczek/);

  await page.click('#show-missing');
  assert.equal(await focusedId(page), 'nowe-1-1-catalogueCode');
  await page.selectOption('#nowe-1-1-catalogueCode', 'PL-650');
  await page.waitForSelector('#nowe-1-1-widthMm');
  await page.click('#nowe-1-1-remove');
  await page.waitForSelector('#nowe-1-1', { state: 'detached' });
  await page.click('#nowe-1-2-remove');
  await page.waitForFunction(() => document.querySelector('#bar-text').textContent.includes('dodasz pozycję'));
  assert.equal(await page.locator('#reading-news').count(), 0);
  await page.click('#add-line');
  await page.waitForFunction(() => document.activeElement.id === 'nowe-1-3-quantity');
});

test('a message with nothing to order says so', async () => {
  panel.standIns.replies.anthropic = () => modelReply(readingOf([]));
  await page.click('#new-enquiry');
  await page.click('#read-message');
  assert.match(await page.innerText('#message-problem'), /Najpierw wpisz/);
  assert.equal(await focusedId(page), 'message-text');
  await page.fill('#message-text', 'Dziękuję za rozmowę');
  await page.click('#read-message');
  await page.waitForSelector('#reading-news');
  assert.match(await page.innerText('#reading-news'), /Nie znaleziono pozycji/);
  assert.equal(await page.innerText('#bar-text'), 'Cena pojawi się, gdy dodasz pozycję.');
});

test('two values in one message stand beside the line', async () => {
  panel.standIns.replies.anthropic = () => modelReply(readingOf([{ ...tarpaulin, quantity: null, conflict: 'Raz jest 8, a raz 6 sztuk.' }]));
  await page.click('#new-enquiry');
  await page.fill('#message-text', '12 sztuk 4 x 3 m');
  await page.click('#read-message');
  await page.waitForSelector('.issues');
  assert.equal((await page.innerText('.issues')).replace(/\s*\n\s*/g, ' | '), 'Uzupełnij: liczba sztuk | Sprawdź: Raz jest 8, a raz 6 sztuk.');
  await page.fill('#nowe-1-1-quantity', '8');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.sums');
  assert.equal(await page.locator('.issues').count(), 0);
});

for (const width of [320, 390, 834, 1280]) {
  test(`nothing sticks out of a ${width} px wide screen`, async () => {
    await page.setViewportSize({ width, height: 700 });
    const isTooWide = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    await page.goto(`${panel.address}/#nowe-zapytanie/wiata`);
    await page.waitForSelector('#message-text');
    assert.equal(await isTooWide(), false);
    const long = { ...tarpaulin, name: 'Bardzodługanazwabezspacji'.repeat(4), catalogueCode: 'BRAK', quantityUnit: 'opakowania zbiorcze' };
    panel.standIns.replies.anthropic = () => modelReply(readingOf([long, tarpaulin]));
    await page.fill('#message-text', 'x'.repeat(300));
    await page.click('#read-message');
    await page.waitForSelector('#nowe-1-2');
    assert.equal(await isTooWide(), false);
  });

  test(`long words of a message fit a ${width} px wide quote, order and customer's page`, async () => {
    await page.setViewportSize({ width, height: 700 });
    const word = 'Bezspacji'.repeat(8);
    panel.standIns.replies.anthropic = () => modelReply(readingOf([tarpaulin], {
      subject: word, address: word, deadline: word, customer: { company: word, person: word, email: '', phone: word, taxId: '' },
    }));
    const widthIsKept = async (name) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), name);
    await page.goto(`${panel.address}/#nowe-zapytanie`);
    await page.fill('#message-text', '12 sztuk 4 x 3 m');
    await page.click('#read-message');
    await page.waitForSelector('#prepare-quote');
    await widthIsKept('enquiry');
    await page.click('#prepare-quote');
    await page.click('#see-as-owner');
    await page.click('#approve-quote');
    await page.waitForSelector('#send-quote');
    await widthIsKept('quote');
    await page.click('#send-quote');
    await page.waitForSelector('#accept-quote');
    await widthIsKept('customer');
    await page.click('#accept-quote');
    await page.click('#show-order');
    await page.waitForSelector('#order-day');
    await widthIsKept('order');
    await page.click('#section-orders');
    await page.waitForSelector('.stages');
    await widthIsKept('orders');
    await page.click('#role-crew');
    await page.waitForSelector('[data-role=crew] .stages');
    await widthIsKept('orders of the crew');
    await page.click('.order-row .subject');
    await page.waitForSelector('.crew-day');
    await widthIsKept('order of the crew');
    await page.click('#bell');
    await page.waitForSelector('.history');
    await widthIsKept('bell');
  });
}
