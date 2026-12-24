import { request } from './request.js';

let shownCopy = null;
let lastRequest = Promise.resolve();

/**
 * One request at a time. The first change creates the copy, so a second one sent before the reply would
 * create another copy, and one of the two changes would be lost.
 */
const inTurn = (send) => {
  const panel = lastRequest.then(async () => {
    const answer = await send();
    shownCopy = answer.copy;
    return answer;
  });
  // The next request waits for this one to end, however it ends; its caller handles the failure.
  lastRequest = panel.catch(() => {});
  return panel;
};

/** The copy this tab is showing: the Worker refuses to show or change any other one in its place. */
const shownCopyHeader = () => (shownCopy ? { 'X-Panel-Copy': shownCopy } : {});

const post = (path, body = {}) =>
  inTurn(() => request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...shownCopyHeader() },
    body: JSON.stringify(body),
  }));

export const fetchPanel = () => inTurn(() => request('/api/panel', { headers: shownCopyHeader() }));

export const readEnquiry = (enquiryId) => post(`/api/enquiries/${encodeURIComponent(enquiryId)}/read`);

export const correctLine = (lineId, field, value) => post(`/api/lines/${encodeURIComponent(lineId)}`, { field, value });

export const prepareQuote = (enquiryId) => post(`/api/enquiries/${encodeURIComponent(enquiryId)}/quote`);

export const sendQuote = (number) => post(`/api/quotes/${number}/send`);

export const withdrawQuote = (number) => post(`/api/quotes/${number}/withdraw`);

export const startOver = () => post('/api/start-over');
