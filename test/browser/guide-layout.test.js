import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { openPanelBeforeEach } from './panel.js';

const panel = openPanelBeforeEach({ hasGuide: true });
let page;
beforeEach(() => { ({ page } = panel); });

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

for (const width of [768, 1024, 1100, 1280, 1366, 1440, 1512, 1536, 1920]) {
  test(`with the steps open the amounts of an order end where its lines end, ${width} px wide`, async () => {
    await page.setViewportSize({ width, height: 820 });
    for (const address of ['#zlecenie/44', '#oferta/45', '#zapytanie/rampa']) {
      await page.goto(`${panel.address}/${address}`);
      await page.waitForFunction((hash) => location.hash === hash && document.querySelector('.locked-net'), address);
      const [line, net, words] = await Promise.all(['.locked-line', '.locked-net', '.locked-line .words'].map((part) => page.locator(part).first().boundingBox()));
      assert.ok(Math.abs(line.x + line.width - (net.x + net.width)) < 2, `${address}: ${JSON.stringify({ line, net })}`);
      assert.ok(net.x >= words.x, `${address}: under the drawing`);
    }
  });
}

// The steps are a column of their own from 1280 px up, and what slides under it makes no scroll bar that would tell.
for (const hasSteps of [true, false]) {
  test(`every column of an open enquiry stays inside its lines, steps ${hasSteps ? 'open' : 'closed'}`, async () => {
    await page.click('#read-enquiry');
    await page.waitForSelector('.enquiry-line');
    if (!hasSteps) await page.click('#guide-close');
    for (let width = 320; width <= 2000; width += 24) {
      await page.setViewportSize({ width, height: 820 });
      const overhang = await page.evaluate(() => {
        const edge = document.querySelector('.lines-area').getBoundingClientRect().right;
        return Math.max(...[...document.querySelectorAll('.enquiry-line > *')].map((part) => part.getBoundingClientRect().right)) - edge;
      });
      assert.ok(overhang < 1, `${width} px: ${overhang}`);
    }
  });
}
