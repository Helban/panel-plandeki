import { templates } from 'virtual:quote-template';
import { visitorAddress } from '../limits/address.js';
import { printedPage } from '../quote-file/ask-browser.js';
import { within } from '../within.js';
import { openLink } from './customer-quote.js';
import { ApiError, file } from './responses.js';

const LATE = Symbol('late');

/** A name typed by a visitor is only data here: without a "<" it cannot end the element that carries it. */
const pageOf = (quote, { before, after }) => `${before}${JSON.stringify(quote).replaceAll('<', '\\u003c')}${after}`;

/** The free plan has ten minutes of the browser a day for the whole account, so the place is taken before it starts. */
const takePlace = async ({ request, env }, copyId) => {
  const { filesPerCopy, filesPerAddress, filesPerDay } = env.LIMITS;
  const isTaken = await env.DAILY_USE.getByName('today').reserve('file', {
    users: [{ name: visitorAddress(request), limit: filesPerAddress }, { name: copyId, limit: filesPerCopy }],
    perDay: filesPerDay,
  });
  if (!isTaken) throw new ApiError(429, 'tooManyFiles');
};

const printed = async (env, html) => {
  const { filePrint: timeoutMs, file: wholeMs } = env.TIMEOUTS_MS;
  try {
    const reply = await within(wholeMs, printedPage(env.BROWSER, { html, timeoutMs }), LATE);
    if (reply === LATE) throw new Error('no answer in time');
    return reply;
  } catch (error) {
    // Whatever has happened to the browser, the customer can still print the page.
    console.error(JSON.stringify({ message: 'no PDF of a quote', error: String(error) }));
    throw new ApiError(503, 'fileUnavailable');
  }
};

/** The quote behind the customer's link as a PDF file. The panel asks for it with the same link. */
export const customerQuoteFile = async ({ request, env }) => {
  const { quote, language, copyId } = await openLink(request, env);
  await takePlace({ request, env }, copyId);
  const reply = await printed(env, pageOf(quote, templates[language]));
  return file(reply.body, { type: 'application/pdf', browserMs: reply.headers.get('X-Browser-Ms-Used') });
};
