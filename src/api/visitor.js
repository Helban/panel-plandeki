import { samplePanel } from '../domain/sample-data.js';
import { editionIn } from '../editions/index.js';
import { visitorAddress } from '../limits/address.js';
import { copyStub } from './copy-stub.js';
import { ApiError } from './responses.js';
import { createSecret, languageOf, sessionOf } from './session.js';

const SHOWN_COPY_HEADER = 'X-Panel-Copy';
const SHOWN_ROLE_HEADER = 'X-Panel-Role';

const unwrap = (outcome) => {
  if (outcome.ok) return outcome.panel;
  if (outcome.reason === 'no-copy') throw new ApiError(410, 'copyExpired');
  throw new ApiError(outcome.reason === 'notYourRole' ? 403 : 422, outcome.reason);
};

/** A tab says which copy it is showing: if that copy is gone, neither a view nor a change may switch it to another. */
const requireShownCopy = (request, session) => {
  const shownCopy = request.headers.get(SHOWN_COPY_HEADER);
  if (shownCopy && shownCopy !== session?.copyId) throw new ApiError(410, 'copyExpired');
};

const sampleOf = (request) => ({ copy: null, ...samplePanel(Date.now(), editionIn(languageOf(request))) });

/** The visitor's own panel, or the sample data for someone who has not changed anything yet. */
export const readPanel = async (request, env) => {
  const session = sessionOf(request);
  requireShownCopy(request, session);
  if (!session) return sampleOf(request);

  const stub = copyStub(env, session.copyId);
  if (!stub) throw new ApiError(410, 'copyExpired');
  return { copy: session.copyId, ...unwrap(await stub.read(session.secret)) };
};

const createCopy = async (request, env) => {
  const address = visitorAddress(request);
  const { success } = await env.NEW_COPIES.limit({ key: address });
  if (!success) throw new ApiError(429, 'tooManyCopies');
  // Every copy writes about 80 rows, and the free plan of the platform stops the whole account at 100 000 a day.
  const isWithinDay = await env.DAILY_USE.getByName('today').reserve('copy', {
    users: [{ name: address, limit: env.LIMITS.copiesPerAddress }], perDay: env.LIMITS.copiesPerDay,
  });
  if (!isWithinDay) throw new ApiError(429, 'tooManyCopiesToday');

  const id = env.COPIES.newUniqueId();
  const session = { copyId: id.toString(), secret: createSecret() };
  await env.COPIES.get(id).create(session.secret, languageOf(request));
  return session;
};

/**
 * Runs one change on the visitor's copy. The first change creates the copy. The copy also hears which role
 * the tab is showing, because another tab may have switched it since.
 */
export const changePanel = async (request, env, change) => {
  const existing = sessionOf(request);
  requireShownCopy(request, existing);

  const session = existing ?? await createCopy(request, env);
  const stub = copyStub(env, session.copyId);
  if (!stub) throw new ApiError(410, 'copyExpired');

  // A first change that does not go through sends no cookie, so nobody could ever open the copy made for it.
  const dropNewCopy = () => (existing ? null : stub.remove(session.secret));
  let outcome;
  try {
    outcome = await change(stub, { secret: session.secret, shownRole: request.headers.get(SHOWN_ROLE_HEADER) });
  } catch (error) {
    await dropNewCopy();
    throw error;
  }
  if (!outcome.ok) await dropNewCopy();
  return { session, panel: { copy: session.copyId, ...unwrap(outcome) } };
};

const openIfAlive = async (session, env) => {
  const outcome = await copyStub(env, session.copyId)?.read(session.secret);
  return outcome?.ok ? { copy: session.copyId, ...outcome.panel } : null;
};

/**
 * Deletes the copy this tab is showing and goes back to the sample data. A tab left behind by a newer
 * copy, started in another tab, gets to see that copy instead of deleting it.
 */
export const startOver = async (request, env) => {
  const session = sessionOf(request);
  if (session) {
    const isShown = request.headers.get(SHOWN_COPY_HEADER) === session.copyId;
    const livePanel = isShown ? null : await openIfAlive(session, env);
    if (livePanel) return { session, panel: livePanel };
    await copyStub(env, session.copyId)?.remove(session.secret);
  }
  return { session: null, panel: sampleOf(request) };
};
