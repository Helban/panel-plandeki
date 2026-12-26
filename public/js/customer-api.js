import { language, pagesIn } from './language.js';
import { createQueue } from './queue.js';
import { request, requestFile } from './request.js';

const enqueue = createQueue();

/**
 * The link carries its secret after the #, which browsers never send: it stays out of server logs and
 * of the previews that messengers make.
 */
export const customerAddress = (copyId, linkSecret) => `${pagesIn(language).quote}#${linkOf(copyId, linkSecret)}`;

/** The part of the address after the #, which opens one quote. */
export const linkOf = (copyId, linkSecret) => `${copyId}.${linkSecret}`;

/** The link this page was opened with. */
export const ownLink = () => location.hash.slice(1);

const bearing = (link) => ({ Authorization: `Bearer ${link}` });

const authorization = () => bearing(ownLink());

export const fetchCustomerQuote = () => enqueue(() => request('/api/customer-quote', { headers: authorization() }));

const answer = (path) => enqueue(() => request(path, { method: 'POST', headers: authorization() }));

export const acceptQuote = () => answer('/api/customer-quote/accept');

export const rejectQuote = () => answer('/api/customer-quote/reject');

/** Takes a few seconds and changes nothing, so it does not keep an answer waiting in the queue. */
export const fetchQuoteFile = (link) => requestFile('/api/customer-quote/file', { method: 'POST', headers: bearing(link) });
