import Anthropic from '@anthropic-ai/sdk';
import { SOLD_BY_SIZE } from '../domain/catalogue.js';
import { readingInstructions } from './instructions.js';
import { readingSchema } from './reading-schema.js';

const MAX_TOKENS = 4000;
const EFFORT = 'medium';

/** A message that could not be read. `code` says which of the two it was: `tooLong` or `unavailable`. */
export class ReadingError extends Error {
  constructor(code, cause) {
    super(code, { cause });
    this.name = 'ReadingError';
    this.code = code;
  }
}

/** Everything that decides about a reading, apart from the model: a stored reading is valid only for the same one. */
export const requestFor = (message) => ({
  max_tokens: MAX_TOKENS,
  system: readingInstructions(SOLD_BY_SIZE),
  output_config: {
    effort: EFFORT,
    format: { type: 'json_schema', schema: readingSchema(SOLD_BY_SIZE.map(({ code }) => code)) },
  },
  messages: [{ role: 'user', content: `<message>\n${message}\n</message>` }],
});

const call = async (client, request) => {
  try {
    return await client.messages.create(request);
  } catch (error) {
    // Out of credit, over the spend limit, overloaded, timed out: the visitor can do the same about each of them.
    if (error instanceof Anthropic.APIError) throw new ReadingError('unavailable', error);
    throw error;
  }
};

/** The schema makes the answer valid, so anything else is a fault of the service and not something to show. */
const requireItems = (raw) => {
  try {
    if (Array.isArray(JSON.parse(raw).items)) return;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  throw new ReadingError('unavailable', new Error('the answer is not a reading'));
};

/** Reads one message. `raw` is exactly what the model wrote. */
export const readMessage = async (client, { model, message }) => {
  const reply = await call(client, { model, ...requestFor(message) });
  if (reply.stop_reason === 'max_tokens') throw new ReadingError('tooLong');
  const answer = reply.content.findLast(({ type }) => type === 'text');
  if (reply.stop_reason !== 'end_turn' || !answer) throw new ReadingError('unavailable', new Error(`stop reason ${reply.stop_reason}`));
  requireItems(answer.text);
  return { raw: answer.text, usage: reply.usage };
};
