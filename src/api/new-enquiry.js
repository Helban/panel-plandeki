import Anthropic from '@anthropic-ai/sdk';
import { storedReadingFor } from '../domain/sample-data.js';
import { parseMessage } from '../domain/submissions.js';
import { visitorAddress } from '../limits/address.js';
import { READING_MODEL } from '../reader/model.js';
import { ReadingError, readMessage } from '../reader/read-message.js';
import { CheckUnavailableError, requireHuman } from './human-check.js';
import { ApiError } from './responses.js';

// Fifteen items take about 11 s and an answer cut at the limit of tokens about 19 s.
const TIMEOUT_MS = 25_000;

const typedByHand = (problem = null) => ({ origin: 'manual', raw: null, model: null, problem });

const logFailure = (error) => console.error(JSON.stringify({
  message: 'live reading failed',
  error: String(error),
  cause: error.cause ? `${error.cause.name} ${error.cause.status ?? ''}`.trim() : null,
}));

const askModel = async (env, message) => {
  // One paid call for one reserved place: the library must not repeat it on its own.
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_URL, maxRetries: 0, timeout: TIMEOUT_MS });
  try {
    const { raw } = await readMessage(client, { model: READING_MODEL, message });
    return { origin: 'live', raw, model: READING_MODEL, problem: null };
  } catch (error) {
    if (!(error instanceof ReadingError)) throw error;
    logFailure(error);
    return typedByHand(error.code);
  }
};

const isAffordable = (env, address) => {
  const { readingsPerAddress: perAddress, readingsPerDay: perDay } = env.LIMITS;
  return env.DAILY_USE.getByName('today').reserve('reading', { address, perAddress, perDay });
};

/** Whoever cannot get a live reading, for whatever reason, goes on with an empty form next to the message. */
const readLive = async ({ request, env, message }, { copy, secret }) => {
  const { success: isCalm } = await env.READING_BURSTS.limit({ key: copy.id.toString() });
  if (!isCalm) return { reading: typedByHand('unavailable') };

  const place = await copy.reserveReading(secret, env.LIMITS.readingsPerCopy);
  if (!place.ok) return { refusal: place };
  if (!place.isReserved || !await isAffordable(env, visitorAddress(request))) return { reading: typedByHand('unavailable') };
  return { reading: await askModel(env, message) };
};

/** Decides what the message will be read by before anything is written. Returns null when it has to be the model. */
const readingWithoutModel = async ({ request, env }, { message, isByHand, token }) => {
  if (isByHand) return typedByHand();
  const stored = storedReadingFor(message);
  if (stored) return { origin: 'stored', ...stored, problem: null };
  try {
    await requireHuman(env, { token, address: request.headers.get('CF-Connecting-IP') ?? undefined });
    return null;
  } catch (error) {
    if (!(error instanceof CheckUnavailableError)) throw error;
    logFailure(error);
    return typedByHand('unavailable');
  }
};

/** Returns the change that adds the enquiry to a copy, for changePanel. */
export const addingEnquiry = async ({ request, env }, { text, basedOn, isByHand, token }) => {
  const { message, problem } = parseMessage(text);
  if (problem) throw new ApiError(422, problem);
  const ready = await readingWithoutModel({ request, env }, { message, isByHand: isByHand === true, token });

  return async (copy, secret) => {
    const { reading, refusal } = ready ? { reading: ready } : await readLive({ request, env, message }, { copy, secret });
    return refusal ?? copy.addEnquiry(secret, { message, basedOn: typeof basedOn === 'string' ? basedOn : null, reading });
  };
};
