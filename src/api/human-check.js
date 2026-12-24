import { ApiError } from './responses.js';

const CHECK_KEY_HEADER = 'X-Check-Key';

const digest = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

/** Thrown when Turnstile itself gives no answer: nobody has failed the check, but nobody has passed it either. */
export class CheckUnavailableError extends Error {
  name = 'CheckUnavailableError';
}

const askTurnstile = async (env, answer) => {
  try {
    const reply = await fetch(env.TURNSTILE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(answer),
      signal: AbortSignal.timeout(env.TIMEOUTS_MS.turnstile),
    });
    return await reply.json();
  } catch (error) {
    // A network failure, the timeout above, or a page of an outage in place of JSON.
    throw new CheckUnavailableError('no answer from Turnstile', { cause: error });
  }
};

// The other codes of a refusal mean that our own call was wrong or that Turnstile is down.
const VISITOR_CODES = ['missing-input-response', 'invalid-input-response', 'timeout-or-duplicate'];

/**
 * The weekly check of the live address is a program, and Turnstile is there to stop programs. It shows a key instead.
 * Without a key set on the server nobody passes this way.
 */
export const isOwnCheck = async (request, env) => {
  const shownKey = request.headers.get(CHECK_KEY_HEADER);
  if (!shownKey || !env.CHECK_KEY) return false;
  return crypto.subtle.timingSafeEqual(await digest(shownKey), await digest(env.CHECK_KEY));
};

/** A token works once and for five minutes, so every live reading needs a new one. */
export const requireHuman = async (env, { token, address }) => {
  if (typeof token !== 'string' || token === '') throw new ApiError(403, 'notVerified');
  const { success, 'error-codes': codes = [] } = await askTurnstile(env, { secret: env.TURNSTILE_SECRET, response: token, remoteip: address });
  if (success === true) return;
  if (codes.some((code) => !VISITOR_CODES.includes(code))) throw new CheckUnavailableError(codes.join(', '));
  throw new ApiError(403, 'notVerified');
};
