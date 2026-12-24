import { createQueue } from './queue.js';
import { request } from './request.js';

const enqueue = createQueue();
let shownCopy = null;
let shownRole = null;

/**
 * One request at a time. The first change creates the copy, so a second one sent before the reply would
 * create another copy, and one of the two changes would be lost.
 */
const inTurn = (send) => enqueue(async () => {
  const answer = await send();
  shownCopy = answer.copy;
  return answer;
});

/**
 * Called with every redraw: until a switch made in another tab is drawn, the person sees, and means, the role from
 * before. What this tab has changed itself counts at once, or the next click would be refused on a slow connection.
 */
export const rememberShownRole = (role) => { shownRole = role; };

/** The copy this tab is showing: the Worker refuses to show or change any other one in its place. */
const shownCopyHeader = () => (shownCopy ? { 'X-Panel-Copy': shownCopy } : {});

const send = (path, { headers = {}, body }) =>
  inTurn(async () => {
    const answer = await request(path, {
      method: 'POST',
      headers: { ...headers, ...shownCopyHeader(), ...(shownRole && { 'X-Panel-Role': shownRole }) },
      body,
    });
    rememberShownRole(answer.role);
    return answer;
  });

const post = (path, body = {}) => send(path, { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** The browser names the type of a form itself, together with what separates its parts. */
const postForm = (path, fields, headers) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  return send(path, { headers, body: form });
};

/** Not a view of the panel, so it needs no turn. */
export const fetchSiteKey = () => request('/api/human-check');

export const fetchPanel = () => inTurn(() => request('/api/panel', { headers: shownCopyHeader() }));

export const readEnquiry = (enquiryId) => post(`/api/enquiries/${encodeURIComponent(enquiryId)}/read`);

/** A file is sent only to be read. Whoever types the lines by hand keeps it. */
export const addEnquiry = ({ file = null, ...submission }) => {
  if (!file || submission.byHand) return post('/api/enquiries', { ...submission, hasDocument: file !== null });
  return postForm('/api/enquiries/with-document', { message: submission.message, document: file }, { 'X-Human-Token': submission.token });
};

export const addLine = (enquiryId) => post(`/api/enquiries/${encodeURIComponent(enquiryId)}/lines`);

export const removeLine = (lineId) => post(`/api/lines/${encodeURIComponent(lineId)}/remove`);

export const matchLine = (lineId, code) => post(`/api/lines/${encodeURIComponent(lineId)}/catalogue`, { code });

export const correctLine = (lineId, field, value) => post(`/api/lines/${encodeURIComponent(lineId)}`, { field, value });

export const prepareQuote = (enquiryId) => post(`/api/enquiries/${encodeURIComponent(enquiryId)}/quote`);

export const approveQuote = (number) => post(`/api/quotes/${number}/approve`);

export const sendQuote = (number) => post(`/api/quotes/${number}/send`);

export const withdrawQuote = (number) => post(`/api/quotes/${number}/withdraw`);

export const moveOrder = (number, stage) => post(`/api/orders/${number}/stage`, { stage });

export const setOrderDay = (number, day) => post(`/api/orders/${number}/day`, { day });

export const switchRole = (role) => post('/api/role', { role });

export const markSeen = (upTo) => post('/api/bell', { upTo });

export const startOver = () => post('/api/start-over');
