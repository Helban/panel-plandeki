import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { focusedId, openPanelBeforeEach, tabTo } from './panel.js';

const panel = openPanelBeforeEach();
let page;
beforeEach(() => { ({ page } = panel); });

// The sample quotes are 41 to 45.
const FIRST_OWN_NUMBER = 46;
const PHONE = { width: 390, height: 600 };

const isInSight = async (selector) => {
  const [box, bar] = await Promise.all([page.locator(selector).boundingBox(), page.locator('#demo-bar').boundingBox()]);
  return box.height > 0 && box.y >= bar.y + bar.height && box.y + box.height <= page.viewportSize().height;
};

const press = async (id) => {
  await tabTo(page, id);
  await page.keyboard.press('Enter');
};

const sendQuote = async (enquiryId = 'ogrodek') => {
  await page.goto(`${panel.address}/#zapytanie/${enquiryId}`);
  await page.click('#prepare-quote');
  await page.click('#send-quote');
  await page.waitForSelector('#accept-quote');
};

test('from the message to an accepted quote with the keyboard only', async () => {
  await press('read-enquiry');
  await page.waitForSelector('#wiata-2-heightMm-3000');
  await press('wiata-2-heightMm-3000');
  await page.waitForSelector('#prepare-quote');
  await press('prepare-quote');
  await page.waitForSelector('#send-quote');
  assert.equal(await focusedId(page), 'page-title');
  await press('send-quote');
  await page.waitForSelector('#accept-quote');
  assert.match(await page.innerText('.sums'), /5\s848,65\szł/);

  await press('accept-quote');
  await page.waitForSelector('#answer-given');
  assert.equal(await focusedId(page), 'answer-given');
  assert.equal(await page.locator('#accept-quote, #reject-quote').count(), 0);
  assert.match(await page.innerText('#demo-bar'), /powstało zlecenie/);

  await page.click('#demo-bar a');
  await page.waitForSelector('#order-day');
  assert.match(await page.innerText('.sources'), new RegExp(`Zlecenie nr\\s${FIRST_OWN_NUMBER}`));
});

test('a customer with the link sees the quote and no way into the panel', async () => {
  await sendQuote();
  const customer = await panel.newVisitorPage();
  await customer.goto(page.url());
  await customer.waitForSelector('#accept-quote');
  assert.equal(await customer.innerText('#demo-bar'), '');
  assert.deepEqual(await customer.locator('a').evaluateAll((links) => links.map(({ href }) => href)), ['https://helban.dev/']);
  assert.match(await customer.innerText('body'), /Dokument przykładowy, firma zmyślona/);

  await customer.click('#reject-quote');
  await customer.waitForSelector('#answer-given');
  await customer.goto(panel.address);
  await customer.waitForSelector('.list-entry');
  assert.doesNotMatch(await customer.innerText('#list'), /oferta odrzucona/);
  await customer.context().close();

  await page.goto(`${panel.address}/#zapytanie/ogrodek`);
  await page.waitForSelector('.last-quote');
  assert.ok(await page.isVisible('#ogrodek-1-quantity'));
});

// Headless Chromium keeps no page for "back" and never hides a tab, so the test sends the events itself.
const RETURNS = {
  'going back': () => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
  'switching tabs': () => document.dispatchEvent(new Event('visibilitychange')),
};
for (const [name, comeBack] of Object.entries(RETURNS)) {
  test(`${name} to a panel left open shows the answer given in the meantime`, async () => {
    await sendQuote();
    const customer = await page.context().newPage();
    await customer.goto(page.url());
    await page.click('#demo-bar a');
    await page.waitForSelector('.status.is-sent');
    await customer.click('#accept-quote');
    await customer.waitForSelector('#answer-given');

    await page.evaluate(comeBack);
    await page.waitForSelector('.quote-state .status.is-accepted');
    assert.equal(await page.locator('#withdraw-quote').count(), 0);
  });
}

for (const answer of ['accept', 'reject']) {
  test(`a phone shows that the "${answer}" got through`, async () => {
    await page.setViewportSize(PHONE);
    await sendQuote();
    await page.click(`#${answer}-quote`);
    await page.waitForSelector('#answer-given');
    assert.ok(await isInSight('#answer-given'));
    assert.doesNotMatch(await page.innerText('#demo-bar'), /Oglądasz/);
  });
}

test('the owner whose link died in the meantime still has the way back', async () => {
  await sendQuote();
  const office = await page.context().newPage();
  await office.goto(`${panel.address}/#oferta/${FIRST_OWN_NUMBER}`);
  await office.click('#withdraw-quote');
  await office.waitForSelector('#ogrodek-1-quantity');
  await page.evaluate(RETURNS['switching tabs']);
  await page.waitForSelector('#notice p');
  assert.equal(await page.locator('#accept-quote').count(), 0);
  assert.ok(await page.isVisible('#demo-bar a'));
});

test('a withdrawn quote opens the enquiry again and kills the link', async () => {
  await sendQuote();
  const link = page.url();
  await page.click('#demo-bar a');
  assert.equal(await page.inputValue('#customer-link'), link);
  await page.click('#withdraw-quote');
  await page.waitForSelector('#ogrodek-1-quantity');
  assert.equal(await focusedId(page), 'page-title');

  await page.goto(link);
  await page.waitForSelector('#notice p');
  assert.match(await page.innerText('#notice'), /Ten link nie działa/);
  assert.equal(await page.locator('#accept-quote').count(), 0);
});

test('an answer that did not get through can be given again', async () => {
  await sendQuote();
  let attempts = 0;
  await page.route('**/accept', (route) => (++attempts <= 2 ? route.abort() : route.continue()));
  for (const size of [page.viewportSize(), PHONE]) {
    await page.setViewportSize(size);
    // The worst place: the button is the last thing on the screen, and everything new comes under it.
    await page.locator('#accept-quote').evaluate((button) => button.scrollIntoView({ block: 'end' }));
    await page.click('#accept-quote');
    await page.waitForSelector('#accept-quote:not([aria-disabled])');
    await page.waitForSelector('#notice p');
    assert.ok(await isInSight('#notice'), JSON.stringify(size));
    assert.doesNotMatch(await page.innerText('#notice'), /[Pp]anel/);
  }
  await page.click('#accept-quote');
  await page.waitForSelector('#answer-given');
  assert.equal(await page.innerText('#notice'), '');
});

test('another link pasted into the same tab opens the other quote', async () => {
  await sendQuote();
  const first = page.url();
  await sendQuote('naczepa');
  assert.match(await page.innerText('h1'), /47$/);
  await page.goto(first);
  await page.waitForFunction(() => document.querySelector('h1')?.textContent.endsWith('46'));
});

test('the largest amounts there can be do not run into the sizes on the narrowest phone', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route('**/api/customer-quote', async (route) => {
    const reply = await route.fetch();
    const visit = await reply.json();
    Object.assign(visit.quote.lines[0], { quantity: 10_000, widthMm: 999_999, heightMm: 999_999 });
    visit.quote.lines[0].price.net = 44_999_910_000_045;
    await route.fulfill({ response: reply, json: visit });
  });
  await sendQuote();
  const [sizes, amount] = await Promise.all(['.amount-ordered span:last-child', '.locked-net'].map((part) => page.locator(part).boundingBox()));
  const isApart = sizes.x + sizes.width <= amount.x || sizes.y >= amount.y + amount.height || amount.y >= sizes.y + sizes.height;
  assert.ok(isApart, JSON.stringify({ sizes, amount }));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
});

test('on paper there are no buttons, and the note about the invented company stays', async () => {
  await sendQuote();
  await page.emulateMedia({ media: 'print' });
  for (const hidden of ['#demo-bar', '.answer']) assert.equal(await page.isVisible(hidden), false, hidden);
  assert.ok(await page.isVisible('.disclaimer'));
});

test('the sheet has its white edge even when the print dialog gives the page none', async () => {
  await sendQuote();
  await page.click('#accept-quote');
  await page.waitForSelector('#answer-given');
  const MILLIMETRE = 96 / 25.4;
  // A sheet of A4 without any margin of the printer, as with "Margins: none".
  await page.setViewportSize({ width: Math.round(210 * MILLIMETRE), height: Math.round(297 * MILLIMETRE) });
  await page.emulateMedia({ media: 'print' });
  const edges = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.brand, h1, .drawing, .locked-net, .sums dd, #answer-given, .disclaimer p')].map((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getBoundingClientRect();
    });
    return { left: Math.min(...boxes.map(({ left }) => left)), right: window.innerWidth - Math.max(...boxes.map(({ right }) => right)), top: Math.min(...boxes.map(({ top }) => top)) };
  });
  for (const [edge, distance] of Object.entries(edges)) assert.ok(distance >= 14 * MILLIMETRE, `${edge}: ${distance / MILLIMETRE} mm`);
  const [words, net] = await Promise.all(['.what', '.locked-net'].map((part) => page.locator(part).first().boundingBox()));
  assert.ok(net.y < words.y + words.height / 2, 'the amount stands beside the words, not under the drawing');

  // A line is never broken between two pages, so what stands inside the last one stays on its page.
  const [lastLine, total] = await Promise.all(['.lines > li:last-child', '.sums'].map((part) => page.locator(part).boundingBox()));
  assert.ok(total.y >= lastLine.y && total.y + total.height <= lastLine.y + lastLine.height, JSON.stringify({ lastLine, total }));
  const [lastWords] = await page.locator('.lines > li:last-child .drawing, .lines > li:last-child .words').evaluateAll((parts) => [Math.max(...parts.map((part) => part.getBoundingClientRect().bottom))]);
  assert.ok(total.y >= lastWords, 'the total does not lie on the last line');
});
