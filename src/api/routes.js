import { parseCorrection } from '../domain/corrections.js';
import { parseDay, parseStage } from '../domain/orders.js';
import { parseRole } from '../domain/roles.js';
import { editionIn } from '../editions/index.js';
import { isTooLongFor } from '../domain/documents.js';
import { parseCatalogueCode } from '../domain/catalogue.js';
import { answerCustomerQuote, readCustomerQuote } from './customer-quote.js';
import { addingDocument, addingEnquiry } from './new-enquiry.js';
import { customerQuoteFile } from './quote-file.js';
import { ApiError, json } from './responses.js';
import { clearedSessionCookie, createSecret, languageOf, sessionCookie } from './session.js';
import { changePanel, readPanel, startOver } from './visitor.js';

// A message of 6000 characters, a Turnstile token of up to 2048 and the escapes of JSON.
const MAX_BODY_CHARACTERS = 30_000;
// Beside a file and not in the form with it, so that it can be checked before the file is let in.
const TOKEN_HEADER = 'X-Human-Token';

const readBody = async (request) => {
  // Refuses a declared giant before reading it; the second check covers a body without a length.
  if (Number(request.headers.get('Content-Length')) > MAX_BODY_CHARACTERS) throw new ApiError(413, 'badRequest');
  const text = await request.text();
  if (text.length > MAX_BODY_CHARACTERS) throw new ApiError(413, 'badRequest');
  try {
    const body = JSON.parse(text);
    if (body !== null && typeof body === 'object') return body;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  throw new ApiError(400, 'badRequest');
};

/** The length has to be known up front: nothing longer than allowed is ever read in. */
const requireAllowedLength = (request) => {
  const length = Number(request.headers.get('Content-Length'));
  if (!length) throw new ApiError(411, 'badRequest');
  if (isTooLongFor(length, { otherFields: MAX_BODY_CHARACTERS })) throw new ApiError(422, 'documentTooBig');
};

const requireSameOrigin = (request) => {
  if (request.headers.get('Origin') !== new URL(request.url).origin) throw new ApiError(403, 'badRequest');
};

const showPanel = async ({ request, env }) => json(await readPanel(request, env));

const change = async ({ request, env }, applyTo) => {
  const { session, panel } = await changePanel(request, env, applyTo);
  return json(panel, { cookie: sessionCookie(session, languageOf(request)) });
};

const readEnquiry = (call) => change(call, (copy, visitor) => copy.readEnquiry(visitor, call.params.id));

const addEnquiry = async (call) => {
  const { message: text, basedOn, byHand, hasDocument, token } = await readBody(call.request);
  const isByHand = byHand === true;
  // Only somebody typing the lines by hand may keep a document to themselves: any other one has to be sent.
  return change(call, await addingEnquiry(call, { text, basedOn, isByHand, token, hasDocument: isByHand && hasDocument === true }));
};

const addEnquiryWithDocument = async (call) => {
  requireAllowedLength(call.request);
  return change(call, await addingDocument(call, call.request.headers.get(TOKEN_HEADER)));
};

const showSiteKey = ({ env }) => json({ siteKey: env.TURNSTILE_SITE_KEY });

const addLine = (call) => change(call, (copy, visitor) => copy.addLine(visitor, call.params.id));

const removeLine = (call) => change(call, (copy, visitor) => copy.removeLine(visitor, call.params.id));

const matchLine = async (call) => {
  const code = parseCatalogueCode((await readBody(call.request)).code, editionIn(languageOf(call.request)));
  if (!code) throw new ApiError(422, 'badRequest');
  return change(call, (copy, visitor) => copy.matchLine(visitor, call.params.id, code));
};

const correctLine = async (call) => {
  const correction = parseCorrection(await readBody(call.request));
  if (!correction) throw new ApiError(422, 'badValue');
  return change(call, (copy, visitor) => copy.correctLine(visitor, call.params.id, correction));
};

const prepareQuote = (call) => change(call, (copy, visitor) => copy.prepareQuote(visitor, call.params.id));

const approveQuote = (call) => change(call, (copy, visitor) => copy.approveQuote(visitor, Number(call.params.number)));

const sendQuote = (call) =>
  change(call, (copy, visitor) => copy.sendQuote(visitor, Number(call.params.number), createSecret()));

const withdrawQuote = (call) => change(call, (copy, visitor) => copy.withdrawQuote(visitor, Number(call.params.number)));

const moveOrder = async (call) => {
  const stage = parseStage((await readBody(call.request)).stage);
  if (!stage) throw new ApiError(422, 'badRequest');
  return change(call, (copy, visitor) => copy.moveOrder(visitor, Number(call.params.number), stage));
};

const setOrderDay = async (call) => {
  const day = parseDay((await readBody(call.request)).day, Date.now());
  if (day === null) throw new ApiError(422, 'badDay');
  return change(call, (copy, visitor) => copy.setOrderDay(visitor, Number(call.params.number), day));
};

const switchRole = async (call) => {
  const role = parseRole((await readBody(call.request)).role);
  if (!role) throw new ApiError(422, 'badRequest');
  return change(call, (copy, visitor) => copy.switchRole(visitor, role));
};

const markSeen = async (call) => {
  const { upTo } = await readBody(call.request);
  if (!Number.isSafeInteger(upTo)) throw new ApiError(422, 'badRequest');
  return change(call, (copy, visitor) => copy.markSeen(visitor, upTo));
};

const showCustomerQuote = async ({ request, env }) => json(await readCustomerQuote(request, env));

const acceptQuote = async ({ request, env }) => json(await answerCustomerQuote(request, env, 'accepted'));

const rejectQuote = async ({ request, env }) => json(await answerCustomerQuote(request, env, 'rejected'));

const beginAgain = async ({ request, env }) => {
  const { session, panel } = await startOver(request, env);
  const language = languageOf(request);
  return json(panel, { cookie: session ? sessionCookie(session, language) : clearedSessionCookie(language) });
};

const route = (method, pathname, handle) => ({ method, pattern: new URLPattern({ pathname }), handle });

const ROUTES = [
  route('GET', '/api/panel', showPanel),
  route('GET', '/api/human-check', showSiteKey),
  route('POST', '/api/enquiries', addEnquiry),
  route('POST', '/api/enquiries/with-document', addEnquiryWithDocument),
  route('POST', '/api/enquiries/:id/read', readEnquiry),
  route('POST', '/api/enquiries/:id/lines', addLine),
  route('POST', '/api/enquiries/:id/quote', prepareQuote),
  route('POST', '/api/lines/:id', correctLine),
  route('POST', '/api/lines/:id/remove', removeLine),
  route('POST', '/api/lines/:id/catalogue', matchLine),
  route('POST', '/api/quotes/:number(\\d+)/approve', approveQuote),
  route('POST', '/api/quotes/:number(\\d+)/send', sendQuote),
  route('POST', '/api/quotes/:number(\\d+)/withdraw', withdrawQuote),
  route('POST', '/api/orders/:number(\\d+)/stage', moveOrder),
  route('POST', '/api/orders/:number(\\d+)/day', setOrderDay),
  route('POST', '/api/role', switchRole),
  route('POST', '/api/bell', markSeen),
  route('GET', '/api/customer-quote', showCustomerQuote),
  route('POST', '/api/customer-quote/accept', acceptQuote),
  route('POST', '/api/customer-quote/reject', rejectQuote),
  // Not a GET: every file uses up a place in the daily limits.
  route('POST', '/api/customer-quote/file', customerQuoteFile),
  route('POST', '/api/start-over', beginAgain),
];

const dispatch = (request, env) => {
  for (const { method, pattern, handle } of ROUTES) {
    const match = request.method === method && pattern.exec(request.url);
    if (!match) continue;
    if (method !== 'GET') requireSameOrigin(request);
    return handle({ request, env, params: match.pathname.groups });
  }
  throw new ApiError(404, 'notFound');
};

export const handleApi = async (request, env) => {
  try {
    return await dispatch(request, env);
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.code }, { status: error.status });
    console.error(JSON.stringify({ message: 'request failed', path: new URL(request.url).pathname, error: String(error) }));
    return json({ error: 'unavailable' }, { status: 503 });
  }
};
