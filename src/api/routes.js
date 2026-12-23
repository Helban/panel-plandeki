import { parseCorrection } from '../domain/corrections.js';
import { ApiError, json } from './responses.js';
import { clearedSessionCookie, sessionCookie } from './session.js';
import { changePanel, readPanel, startOver } from './visitor.js';

const MAX_BODY_CHARACTERS = 10_000;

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

const requireSameOrigin = (request) => {
  if (request.headers.get('Origin') !== new URL(request.url).origin) throw new ApiError(403, 'badRequest');
};

const showPanel = async ({ request, env }) => json(await readPanel(request, env));

const readEnquiry = async ({ request, env, params }) => {
  const { session, panel } = await changePanel(request, env, (copy, secret) => copy.readEnquiry(secret, params.id));
  return json(panel, { cookie: sessionCookie(session) });
};

const correctLine = async ({ request, env, params }) => {
  const correction = parseCorrection(await readBody(request));
  if (!correction) throw new ApiError(422, 'badValue');
  const { session, panel } = await changePanel(request, env, (copy, secret) =>
    copy.correctLine(secret, params.id, correction));
  return json(panel, { cookie: sessionCookie(session) });
};

const beginAgain = async ({ request, env }) => {
  const { session, panel } = await startOver(request, env);
  return json(panel, { cookie: session ? sessionCookie(session) : clearedSessionCookie() });
};

const ROUTES = [
  { method: 'GET', pattern: new URLPattern({ pathname: '/api/panel' }), handle: showPanel },
  { method: 'POST', pattern: new URLPattern({ pathname: '/api/enquiries/:id/read' }), handle: readEnquiry },
  { method: 'POST', pattern: new URLPattern({ pathname: '/api/lines/:id' }), handle: correctLine },
  { method: 'POST', pattern: new URLPattern({ pathname: '/api/start-over' }), handle: beginAgain },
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
