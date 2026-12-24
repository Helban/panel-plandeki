import { MAX_DOCUMENT_TOKENS } from '../domain/documents.js';
import { storedReadingFor } from '../domain/sample-data.js';
import { parseMessage } from '../domain/submissions.js';
import { visitorAddress } from '../limits/address.js';
import { CheckUnavailableError, isOwnCheck, requireHuman } from './human-check.js';
import { ApiError } from './responses.js';

const typedByHand = (problem = null) => ({ origin: 'manual', raw: null, model: null, problem });

const isAffordable = (env, address) => {
  const { readingsPerAddress: perAddress, readingsPerDay: perDay } = env.LIMITS;
  return env.DAILY_USE.getByName('today').reserve('reading', { address, perAddress, perDay });
};

/** Whoever cannot get a live reading, for whatever reason, goes on with an empty form next to the message. */
const readLive = async ({ request, env }, { message, reader }, { copy, visitor }) => {
  const place = await copy.reserveReading(visitor, env.LIMITS.readingsPerCopy);
  if (!place.ok) return { refusal: place };
  if (!place.isReserved) return { reading: typedByHand('copyUsedUp') };
  if (!await isAffordable(env, visitorAddress(request))) {
    await copy.returnReading(visitor.secret);
    return { reading: typedByHand('unavailable') };
  }
  const { raw, model, problem } = await reader.read(message);
  // The day keeps its count, because a failed call may have cost money. The visitor got nothing for it.
  if (problem === 'unavailable') await copy.returnReading(visitor.secret);
  return { reading: problem ? typedByHand(problem) : { origin: 'live', raw, model, problem } };
};

/** From the cheapest to the dearest. Whoever does not get through costs nothing and leaves nothing behind. */
const checkBeforePaying = async ({ request, env }, { message, token, reader, hasDocument }) => {
  if (!await isOwnCheck(request, env)) await requireHuman(env, { token, address: request.headers.get('CF-Connecting-IP') ?? undefined });
  const { success: isCalm } = await env.READING_BURSTS.limit({ key: visitorAddress(request) });
  if (!isCalm) return typedByHand('unavailable');
  if (!hasDocument) return null;

  const { tokens, problem } = await reader.count(message);
  if (problem) throw new ApiError(422, problem);
  if (tokens === null) return typedByHand('unavailable');
  if (tokens > MAX_DOCUMENT_TOKENS) throw new ApiError(422, 'documentTooLong');
  return null;
};

/** Decides what the message will be read by before anything is written. Returns null when it has to be the model. */
const readingWithoutModel = async (call, submission) => {
  if (submission.isByHand) return typedByHand();
  const stored = submission.hasDocument ? null : storedReadingFor(submission.message);
  if (stored) return { origin: 'stored', ...stored, problem: null };
  try {
    return await checkBeforePaying(call, submission);
  } catch (error) {
    if (!(error instanceof CheckUnavailableError)) throw error;
    console.error(JSON.stringify({ message: 'no answer about a visitor', error: String(error) }));
    return typedByHand('unavailable');
  }
};

/** Every enquiry gets an object of its own to read it. Asking for one costs nothing until it is used. */
export const newReader = (env) => env.READERS.get(env.READERS.newUniqueId());

/**
 * Returns the change that adds the enquiry to a copy, for changePanel. With `hasDocument` there is a PDF: `reader` holds it, or
 * the visitor keeps it and types the lines by hand.
 */
export const addingEnquiry = async (call, { text, basedOn, isByHand, token, hasDocument, reader = newReader(call.env) }) => {
  const { message, problem } = parseMessage(text, { mayBeEmpty: hasDocument });
  if (problem) throw new ApiError(422, problem);
  const ready = await readingWithoutModel(call, { message, isByHand, token, reader, hasDocument });

  const enquiryWith = (reading) =>
    ({ message, basedOn: typeof basedOn === 'string' ? basedOn : null, document: hasDocument ? 'own' : 'none', reading });

  return async (copy, visitor) => {
    if (ready) return copy.addEnquiry(visitor, enquiryWith(ready));
    const { reading, refusal } = await readLive(call, { message, reader }, { copy, visitor });
    // The shown role was compared before the reading was paid for. A switch made since then must not waste it.
    return refusal ?? copy.addEnquiry({ secret: visitor.secret }, enquiryWith(reading));
  };
};
