import { createQueue } from './queue.js';
import { request } from './request.js';

const enqueue = createQueue();

/**
 * The link carries its secret after the #, which browsers never send: it stays out of server logs and
 * of the previews that messengers make.
 */
export const customerAddress = (copyId, linkSecret) => `/oferta#${copyId}.${linkSecret}`;

const authorization = () => ({ Authorization: `Bearer ${location.hash.slice(1)}` });

export const fetchCustomerQuote = () => enqueue(() => request('/api/customer-quote', { headers: authorization() }));

const answer = (path) => enqueue(() => request(path, { method: 'POST', headers: authorization() }));

export const acceptQuote = () => answer('/api/customer-quote/accept');

export const rejectQuote = () => answer('/api/customer-quote/reject');
