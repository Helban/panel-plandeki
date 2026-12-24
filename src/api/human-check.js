import { ApiError } from './responses.js';

const TIMEOUT_MS = 5000;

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
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return await reply.json();
  } catch (error) {
    // A network failure, the timeout above, or a page of an outage in place of JSON.
    throw new CheckUnavailableError('no answer from Turnstile', { cause: error });
  }
};

// The other codes of a refusal mean that our own call was wrong or that Turnstile is down.
const VISITOR_CODES = ['missing-input-response', 'invalid-input-response', 'timeout-or-duplicate'];

/** A token works once and for five minutes, so every live reading needs a new one. */
export const requireHuman = async (env, { token, address }) => {
  if (typeof token !== 'string' || token === '') throw new ApiError(403, 'notVerified');
  const { success, 'error-codes': codes = [] } = await askTurnstile(env, { secret: env.TURNSTILE_SECRET, response: token, remoteip: address });
  if (success === true) return;
  if (codes.some((code) => !VISITOR_CODES.includes(code))) throw new CheckUnavailableError(codes.join(', '));
  throw new ApiError(403, 'notVerified');
};
