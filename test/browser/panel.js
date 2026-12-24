import { after, afterEach, before, beforeEach } from 'node:test';
import { chromium } from 'playwright';
import { startServer } from '../worker/visitor.js';

const DESKTOP = { width: 1280, height: 800 };
const TIMEOUT_MS = 5000;

/** Registers the hooks of a test file: one server and browser, and a new visitor on the start page every time. */
export const openPanelBeforeEach = () => {
  const panel = {
    newVisitorPage: async () => {
      const context = await panel.browser.newContext({ viewport: DESKTOP, locale: 'pl-PL' });
      context.setDefaultTimeout(TIMEOUT_MS);
      return context.newPage();
    },
  };
  before(async () => {
    panel.server = await startServer();
    panel.address = String((await panel.server.listen()).url).replace(/\/$/, '');
    panel.browser = await chromium.launch();
  });
  after(async () => {
    await panel.browser.close();
    await panel.server.close();
  });
  beforeEach(async () => {
    panel.page = await panel.newVisitorPage();
    await panel.page.goto(panel.address);
    await panel.page.waitForSelector('h1');
  });
  afterEach(() => panel.page.context().close());
  return panel;
};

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
