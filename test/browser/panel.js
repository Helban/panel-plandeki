import { after, afterEach, before, beforeEach } from 'node:test';
import * as playwright from 'playwright';
import { startStandIns } from '../worker/stand-ins.js';
import { nextAddress, startServer } from '../worker/visitor.js';

// BROWSER=firefox or BROWSER=webkit runs the same tests in another engine, once it is installed.
const engine = playwright.default[process.env.BROWSER ?? 'chromium'];
const DESKTOP = { width: 1280, height: 800 };
const TIMEOUT_MS = 5000;

/**
 * Registers the hooks of a test file: one server and browser, and a new visitor on the start page every time.
 * The steps through the demo are closed, unless the test is about them. `path` is the start page of a language.
 */
export const openPanelBeforeEach = ({ hasGuide = false, path = '/' } = {}) => {
  const panel = {
    newVisitorPage: async () => {
      const context = await panel.browser.newContext({ viewport: DESKTOP, locale: 'pl-PL', extraHTTPHeaders: { 'CF-Connecting-IP': nextAddress() } });
      context.setDefaultTimeout(TIMEOUT_MS);
      if (!hasGuide) await context.addInitScript(() => localStorage.setItem('guide', 'closed'));
      return context.newPage();
    },
  };
  before(async () => {
    panel.standIns = await startStandIns();
    panel.server = await startServer({ services: panel.standIns.services });
    panel.address = String((await panel.server.listen()).url).replace(/\/$/, '');
    panel.browser = await engine.launch();
  });
  after(async () => {
    // The browser is missing when its engine is not installed; the server must stop all the same.
    await panel.browser?.close();
    await panel.server.close();
    panel.standIns.close();
  });
  beforeEach(async () => {
    panel.page = await panel.newVisitorPage();
    await panel.page.goto(`${panel.address}${path}`);
    await panel.page.waitForSelector('#page-title');
  });
  afterEach(() => panel.page?.context().close());
  return panel;
};

// What the page needs of Turnstile. `answer` is the callback it calls back with.
const checkAnswering = (answer) => `window.turnstile = {
  render: (area, options) => { setTimeout(() => options['${answer}']?.('human'), 50); return 'widget'; },
  remove: () => {},
};`;

/** Stands in for Turnstile. Without an answer the browser blocks it. */
export const useCheck = async (page, answer = 'callback') => {
  await page.unroute('https://challenges.cloudflare.com/**');
  await page.route('https://challenges.cloudflare.com/**', (route) =>
    (answer ? route.fulfill({ contentType: 'text/javascript', body: checkAnswering(answer) }) : route.abort()));
};

/** Whether the focused control is on the screen and clear of the bars that stick to its edges. */
export const isFocusInSight = (page) => page.evaluate(() => {
  const { top, bottom } = document.activeElement.getBoundingClientRect();
  const isInside = (bar) => bar?.contains(document.activeElement);
  const edgeOf = (id, side, otherwise) => {
    const bar = document.getElementById(id);
    const box = bar?.getBoundingClientRect();
    return box?.height && !isInside(bar) ? box[side] : otherwise;
  };
  return top >= edgeOf('demo-bar', 'bottom', 0) && bottom <= edgeOf('bar', 'top', window.innerHeight);
});

export const focusedId = (page) => page.evaluate(() => document.activeElement.id);

/** Moves only with the Tab key, the way a person without a mouse does. */
export const tabTo = async (page, id) => {
  const MAX_STEPS = 60;
  for (let step = 0; step < MAX_STEPS; step++) {
    if (await focusedId(page) === id) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`The Tab key never reaches ${id}`);
};
