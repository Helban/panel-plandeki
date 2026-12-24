import Anthropic from '@anthropic-ai/sdk';
import { storedReadingFor } from '../domain/sample-data.js';
import { parseMessage } from '../domain/submissions.js';
import { visitorAddress } from '../limits/address.js';
import { READING_MODEL } from '../reader/model.js';
import { ReadingError, readMessage } from '../reader/read-message.js';
import { CheckUnavailableError, isOwnCheck, requireHuman } from './human-check.js';
import { ApiError } from './responses.js';

const typedByHand = (problem = null) => ({ origin: 'manual', raw: null, model: null, problem });

const logFailure = (error) => console.error(JSON.stringify({
  message: 'live reading failed',
  error: String(error),
  cause: error.cause ? `${error.cause.name} ${error.cause.status ?? ''}`.trim() : null,
}));

const askModel = async (env, message) => {
  // One paid call for one reserved place: the library must not repeat it on its own.
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_URL, maxRetries: 0, timeout: env.TIMEOUTS_MS.model });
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
const readLive = async ({ request, env, message }, { copy, visitor }) => {
  const address = visitorAddress(request);
  const { success: isCalm } = await env.READING_BURSTS.limit({ key: address });
  if (!isCalm) return { reading: typedByHand('unavailable') };

  const place = await copy.reserveReading(visitor, env.LIMITS.readingsPerCopy);
  if (!place.ok) return { refusal: place };
  if (!place.isReserved) return { reading: typedByHand('copyUsedUp') };
  if (!await isAffordable(env, address)) {
    await copy.returnReading(visitor.secret);
    return { reading: typedByHand('unavailable') };
  }
  const reading = await askModel(env, message);
  // The day keeps its count, because a failed call may have cost money. The visitor got nothing for it.
  if (reading.problem === 'unavailable') await copy.returnReading(visitor.secret);
  return { reading };
};

/** Decides what the message will be read by before anything is written. Returns null when it has to be the model. */
const readingWithoutModel = async ({ request, env }, { message, isByHand, token }) => {
  if (isByHand) return typedByHand();
  const stored = storedReadingFor(message);
  if (stored) return { origin: 'stored', ...stored, problem: null };
  if (await isOwnCheck(request, env)) return null;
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

  const enquiryWith = (reading) => ({ message, basedOn: typeof basedOn === 'string' ? basedOn : null, reading });

  return async (copy, visitor) => {
    if (ready) return copy.addEnquiry(visitor, enquiryWith(ready));
    const { reading, refusal } = await readLive({ request, env, message }, { copy, visitor });
    // The shown role was compared before the reading was paid for. A switch made since then must not waste it.
    return refusal ?? copy.addEnquiry({ secret: visitor.secret }, enquiryWith(reading));
  };
};
