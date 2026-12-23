import { samplePanel } from '../domain/sample-data.js';
import { ApiError } from './responses.js';
import { createSecret, readSession } from './session.js';

const EXPECTED_COPY_HEADER = 'X-Panel-Copy';

const copyStub = (env, copyId) => {
  try {
    return env.COPIES.get(env.COPIES.idFromString(copyId));
  } catch (error) {
    // idFromString rejects an id that was not issued by this namespace.
    if (error instanceof TypeError) return null;
    throw error;
  }
};

const unwrap = (outcome) => {
  if (outcome.ok) return outcome.panel;
  if (outcome.reason === 'no-copy') throw new ApiError(410, 'copyExpired');
  throw new ApiError(422, outcome.reason);
};

/** The visitor's own panel, or the sample data for someone who has not changed anything yet. */
export const readPanel = async (request, env) => {
  const session = readSession(request.headers.get('Cookie'));
  if (!session) return { copy: null, ...samplePanel(Date.now()) };

  const stub = copyStub(env, session.copyId);
  if (!stub) throw new ApiError(410, 'copyExpired');
  return { copy: session.copyId, ...unwrap(await stub.read(session.secret)) };
};

const createCopy = async (request, env) => {
  const visitorAddress = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const { success } = await env.NEW_COPIES.limit({ key: visitorAddress });
  if (!success) throw new ApiError(429, 'tooManyCopies');

  const id = env.COPIES.newUniqueId();
  const session = { copyId: id.toString(), secret: createSecret() };
  await env.COPIES.get(id).create(session.secret);
  return session;
};

/**
 * Runs one change on the visitor's copy. The first change creates the copy.
 * The page says which copy it is showing: if that copy is gone, the change must not land in a new one.
 */
export const changePanel = async (request, env, change) => {
  const shownCopy = request.headers.get(EXPECTED_COPY_HEADER);
  const existing = readSession(request.headers.get('Cookie'));
  if (shownCopy && shownCopy !== existing?.copyId) throw new ApiError(410, 'copyExpired');

  const session = existing ?? await createCopy(request, env);
  const stub = copyStub(env, session.copyId);
  if (!stub) throw new ApiError(410, 'copyExpired');

  const outcome = await change(stub, session.secret);
  // A refused first change sends no cookie, so nobody could ever open the copy made for it.
  if (!outcome.ok && !existing) await stub.remove(session.secret);
  return { session, panel: { copy: session.copyId, ...unwrap(outcome) } };
};

/** Deletes the visitor's copy, if there is one, and forgets it. */
export const discardCopy = async (request, env) => {
  const session = readSession(request.headers.get('Cookie'));
  const stub = session && copyStub(env, session.copyId);
  if (stub) await stub.remove(session.secret);
  return { copy: null, ...samplePanel(Date.now()) };
};
