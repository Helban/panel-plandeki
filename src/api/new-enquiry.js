import { MAX_DOCUMENT_TOKENS } from '../domain/documents.js';
import { storedReadingFor } from '../domain/sample-data.js';
import { parseMessage } from '../domain/submissions.js';
import { editionIn } from '../editions/index.js';
import { visitorAddress } from '../limits/address.js';
import { CheckUnavailableError, isOwnCheck, requireHuman } from './human-check.js';
import { ApiError } from './responses.js';
import { languageOf } from './session.js';

const typedByHand = (problem = null) => ({ origin: 'manual', raw: null, model: null, problem });

/** Every enquiry gets an object of its own to read it. */
const newReader = (env) => env.READERS.get(env.READERS.newUniqueId());

const isAffordable = (env, address) => {
  const { readingsPerAddress: perAddress, readingsPerDay: perDay } = env.LIMITS;
  return env.DAILY_USE.getByName('today').reserve('reading', { users: [{ name: address, limit: perAddress }], perDay });
};

/** A reader can be stopped in the middle, by a deploy for one. For the visitor that is an outage like any other. */
const readBy = async (reader, enquiry) => {
  try {
    return await reader.read(enquiry);
  } catch (error) {
    console.error(JSON.stringify({ message: 'the reader has stopped', error: String(error) }));
    return { raw: null, model: null, problem: 'unavailable' };
  }
};

/** Whoever cannot get a live reading, for whatever reason, goes on with an empty form next to the message. */
const readLive = async ({ request, env }, { enquiry, reader }, { copy, visitor }) => {
  const place = await copy.reserveReading(visitor, env.LIMITS.readingsPerCopy);
  if (!place.ok) return { refusal: place };
  if (!place.isReserved) return { reading: typedByHand('copyUsedUp') };
  if (!await isAffordable(env, visitorAddress(request))) {
    await copy.returnReading(visitor.secret);
    return { reading: typedByHand('unavailable') };
  }
  const { raw, model, problem } = await readBy(reader, enquiry);
  // The day keeps its count, because a failed call may have cost money. The visitor got nothing for it.
  if (problem === 'unavailable') await copy.returnReading(visitor.secret);
  return { reading: problem ? typedByHand(problem) : { origin: 'live', raw, model, problem } };
};

const isHumanAndCalm = async ({ request, env }, token) => {
  if (!await isOwnCheck(request, env)) await requireHuman(env, { token, address: request.headers.get('CF-Connecting-IP') ?? undefined });
  const { success: isCalm } = await env.READING_BURSTS.limit({ key: visitorAddress(request) });
  return isCalm;
};

/** Asks for nothing that costs. Returns whether a live reading may go on; a visitor who fails the check is refused. */
const isAdmitted = async (call, token) => {
  try {
    return await isHumanAndCalm(call, token);
  } catch (error) {
    if (!(error instanceof CheckUnavailableError)) throw error;
    console.error(JSON.stringify({ message: 'no answer about a visitor', error: String(error) }));
    return false;
  }
};

/** Decides what the message will be read by before anything is written. Returns null when it has to be the model. */
const readingWithoutModel = async (call, { message, isByHand, token }) => {
  if (isByHand) return typedByHand();
  const stored = storedReadingFor(message, editionIn(languageOf(call.request)));
  if (stored) return { origin: 'stored', ...stored, problem: null };
  return await isAdmitted(call, token) ? null : typedByHand('unavailable');
};

/** The change for changePanel. `ready` is the reading, or null when `question` has yet to be read by the model. */
const adding = (call, { message, basedOn = null, document }, { ready, question }) => {
  const enquiryWith = (reading) => ({ message, basedOn, document, reading });
  return async (copy, visitor) => {
    if (ready) return copy.addEnquiry(visitor, enquiryWith(ready));
    const { reading, refusal } = await readLive(call, question, { copy, visitor });
    return refusal ?? copy.addPaidEnquiry(visitor.secret, enquiryWith(reading));
  };
};

const requireMessage = (text, { hasDocument }) => {
  const { message, problem } = parseMessage(text, { mayBeEmpty: hasDocument });
  if (problem) throw new ApiError(422, problem);
  return message;
};

/** Returns the change that adds a message. `hasDocument` says that the visitor keeps a file and types the lines by hand. */
export const addingEnquiry = async (call, { text, basedOn, isByHand, token, hasDocument }) => {
  const message = requireMessage(text, { hasDocument });
  const ready = await readingWithoutModel(call, { message, isByHand, token });
  return adding(
    call,
    { message, basedOn: typeof basedOn === 'string' ? basedOn : null, document: hasDocument ? 'own' : 'none' },
    { ready, question: { enquiry: { message, hasDocument: false, language: languageOf(call.request) }, reader: newReader(call.env) } },
  );
};

/** Asks for free how long the document is for the model, which also shows whether it opens. */
const requireReadable = async ({ reader, enquiry }) => {
  const { tokens, problem } = await reader.count(enquiry);
  if (problem) throw new ApiError(422, problem);
  if (tokens > MAX_DOCUMENT_TOKENS) throw new ApiError(422, 'documentTooLong');
  return tokens === null ? typedByHand('unavailable') : null;
};

/**
 * Returns the change that adds a message with its PDF, both still on their way in the body of the request. Nobody takes the
 * file over before the visitor is known to be a person: a slow sender keeps the object that receives it running.
 */
export const addingDocument = async (call, token) => {
  // The page still has the message and the file, and offers to type the lines by hand.
  if (!await isAdmitted(call, token)) throw new ApiError(503, 'readingUnavailable');
  const { request, env } = call;
  const reader = newReader(env);
  const { text, problem } = await reader.open(request.body, request.headers.get('Content-Type') ?? '');
  if (problem) throw new ApiError(422, problem);
  const message = requireMessage(text, { hasDocument: true });
  const question = { enquiry: { message, hasDocument: true, language: languageOf(request) }, reader };
  return adding(call, { message, document: 'own' }, { ready: await requireReadable(question), question });
};
