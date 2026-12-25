import assert from 'node:assert/strict';
import { test } from 'node:test';
import { printedPage } from '../../src/quote-file/ask-browser.js';

const PDF = () => new Response('%PDF-', { headers: { 'Content-Type': 'application/pdf' } });
const tooMany = (retryAfter) => () => Response.json({ success: false }, { status: 429, headers: retryAfter ? { 'Retry-After': retryAfter } : {} });

const browserWith = (...replies) => {
  const calls = [];
  return {
    calls,
    quickAction: async (action, options) => {
      calls.push({ action, options });
      return replies[calls.length - 1]();
    },
  };
};

const print = (browser) => printedPage(browser, { html: '<p>', timeoutMs: 5 });

test('the page is printed on A4, once it says that it is ready', async () => {
  const browser = browserWith(PDF);
  assert.equal(await (await print(browser)).text(), '%PDF-');
  assert.deepEqual(browser.calls, [{
    action: 'pdf',
    options: { html: '<p>', waitForSelector: { selector: 'body.is-ready' }, pdfOptions: { format: 'a4' }, actionTimeout: 5 },
  }]);
});

test('whoever comes too soon after somebody else waits for a turn, once', async () => {
  const patient = browserWith(tooMany('0.01'), PDF);
  assert.equal((await print(patient)).status, 200);
  const unlucky = browserWith(tooMany('0.01'), tooMany('0.01'), PDF);
  await assert.rejects(print(unlucky), /answered 429/);
  assert.equal(unlucky.calls.length, 2);
});

test('nobody waits for tomorrow, or for a time that was not given', async () => {
  for (const retryAfter of ['3600', null, 'Fri, 25 Dec 2026 12:00:00 GMT']) {
    const browser = browserWith(tooMany(retryAfter), PDF);
    await assert.rejects(print(browser), /answered 429/, String(retryAfter));
    assert.equal(browser.calls.length, 1);
  }
});

test('an answer that is not a PDF file is never passed on as one', async () => {
  for (const reply of [() => Response.json({ success: true }), () => new Response('%PDF-', { status: 422, headers: { 'Content-Type': 'application/pdf' } })]) {
    await assert.rejects(print(browserWith(reply)), /Browser Run answered/);
  }
});
