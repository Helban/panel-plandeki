import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { focusedId, openPanelBeforeEach, tabTo } from './panel.js';

const panel = openPanelBeforeEach();
let page;
beforeEach(() => { ({ page } = panel); });

const LISTS = ['unanswered', 'toApprove', 'thisWeek', 'late', 'accepted'];

const openToday = async () => {
  await page.click('#role-owner');
  await page.click('#section-today');
  await page.waitForSelector('.today');
};

test('every number of the day is the length of the list behind it, and the amount is its sum', async () => {
  await openToday();
  const shown = Object.fromEntries(await Promise.all(LISTS.map(async (name) => [name, await page.innerText(`#today-${name}`)])));
  assert.deepEqual([shown.unanswered, shown.toApprove, shown.late], ['5', '1', '1']);
  const groszeIn = (text) => Number(text.replace(/[^\d]/g, ''));
  for (const name of LISTS) {
    await page.click(`#today-${name}`);
    await page.waitForSelector('.back-link');
    const rows = await page.locator('.record').count();
    assert.equal(await page.innerText('h1 .count'), String(rows), name);
    if (name === 'accepted') {
      const amounts = await page.locator('.record .detail').allInnerTexts();
      const sum = amounts.reduce((total, amount) => total + groszeIn(amount), 0);
      assert.deepEqual([groszeIn(shown.accepted), groszeIn(await page.innerText('.list-total strong'))], [sum, sum]);
    } else {
      assert.equal(shown[name], String(rows), name);
    }
    await page.goBack();
    await page.waitForSelector('.today');
  }
});

test('the late order is reached from its number with the keyboard', async () => {
  await openToday();
  await tabTo(page, 'today-late');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.record');
  assert.equal(await focusedId(page), 'page-title');
  assert.match(await page.innerText('.record'), /Plandeka na burty[\s\S]*po terminie/);
  await page.click('.record a');
  await page.waitForSelector('#order-day');
  await page.click('#move-42-done');
  await page.waitForSelector('.facts .is-done');
  await page.click('#section-today');
  await page.click('#today-late');
  await page.waitForSelector('.empty-stage');
  assert.match(await page.innerText('#page'), /Nic tu teraz nie czeka/);
});

test('the office has no "Dziś", not even by its address', async () => {
  await page.goto(`${panel.address}/#dzis`);
  await page.waitForSelector('#read-enquiry');
  assert.equal(await page.locator('#section-today, .today').count(), 0);
  await page.click('#role-owner');
  await page.waitForSelector('.today');
});

test('the name of a customer opens their card from an enquiry, a quote and an order', async () => {
  for (const [address, name] of [['#zapytanie/wiata', 'Skład Drewna Siedem Sęków'], ['#oferta/45', 'Transport Trzy Osie'], ['#zlecenie/44', 'Kawiarnia Cztery Parasole'], ['#zlecenia', 'Kawiarnia Cztery Parasole']]) {
    await page.goto(`${panel.address}/${address}`);
    await page.locator('#page .customer-name').first().click();
    await page.waitForSelector('.contact');
    assert.equal(await page.innerText('h1'), name, address);
  }
  assert.match(await page.innerText('.contact'), /cztery\.parasole@example\.com/);
  assert.deepEqual(await page.locator('#page h2 .count').allInnerTexts(), ['2', '1', '1']);
  assert.match(await page.innerText('.history li >> nth=0'), /Biuro\s+Osłony ogródka na zimę/);
  await page.click('.record a >> nth=0');
  await page.waitForSelector('#ogrodek-1-quantity');
});

test('the orders come out as a file with the same rows as the list', async () => {
  await page.click('#section-orders');
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#export-orders')]);
  assert.match(file.suggestedFilename(), /^zlecenia-\d{4}-\d\d-\d\d\.csv$/);
  const csv = readFileSync(await file.path());
  assert.deepEqual([...csv.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const rows = csv.toString('utf8').trim().split('\r\n');
  assert.equal(rows.length, 1 + await page.locator('.order-row').count());
  assert.match(csv.toString('utf8'), /Skład Drewna Siedem Sęków/);
  await page.click('#role-crew');
  await page.waitForSelector('[data-role=crew] .order-row');
  assert.equal(await page.locator('#export-orders, .customer-name').count(), 0);
});

for (const width of [320, 390, 834]) {
  test(`the card, the numbers and their lists fit a ${width} px wide screen`, async () => {
    await page.setViewportSize({ width, height: 700 });
    await openToday();
    for (const address of ['#dzis', '#dzis/bez-odpowiedzi', '#dzis/przyjete', '#dzis/spoznione', '#klient/siedem-sekow']) {
      await page.goto(`${panel.address}/${address}`);
      await page.waitForFunction((hash) => document.querySelector(hash.includes('klient') ? '.contact' : hash === '#dzis' ? '.today' : '.record') !== null, address);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), address);
    }
  });
}
