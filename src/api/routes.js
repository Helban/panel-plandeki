import { ApiError, json } from './responses.js';
import { clearedSessionCookie, sessionCookie } from './session.js';
import { changePanel, discardCopy, readPanel } from './visitor.js';

const MAX_BODY_CHARACTERS = 10_000;

const readBody = async (request) => {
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

const changeStatus = async ({ request, env, params }) => {
  const { status } = await readBody(request);
  const { session, panel } = await changePanel(request, env, (copy, secret) =>
    copy.setEnquiryStatus(secret, params.id, status));
  return json(panel, { cookie: sessionCookie(session) });
};

const startOver = async ({ request, env }) =>
  json(await discardCopy(request, env), { cookie: clearedSessionCookie() });

const ROUTES = [
  { method: 'GET', pattern: new URLPattern({ pathname: '/api/panel' }), handle: showPanel },
  { method: 'POST', pattern: new URLPattern({ pathname: '/api/enquiries/:id/status' }), handle: changeStatus },
  { method: 'POST', pattern: new URLPattern({ pathname: '/api/start-over' }), handle: startOver },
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
