import Anthropic from '@anthropic-ai/sdk';
import { SOLD_BY_SIZE } from '../domain/catalogue.js';
import { readingInstructions } from './instructions.js';
import { matchesSchema } from './matches-schema.js';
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

const parsed = (text) => {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
};

/** What the model wrote, or a ReadingError: a refusal or an answer in another shape is nothing a person can use. */
const answerOf = ({ stop_reason: stopReason, content = [] }, schema) => {
  if (stopReason === 'max_tokens') throw new ReadingError('tooLong');
  const answer = content.findLast(({ type }) => type === 'text');
  if (stopReason !== 'end_turn' || !answer) throw new ReadingError('unavailable', new Error(`stop reason ${stopReason}`));
  if (!matchesSchema(parsed(answer.text), schema)) throw new ReadingError('unavailable', new Error('the answer is not a reading'));
  return answer.text;
};

/** Reads one message. `raw` is exactly what the model wrote. */
export const readMessage = async (client, { model, message }) => {
  const request = requestFor(message);
  const reply = await call(client, { model, ...request });
  return { raw: answerOf(reply, request.output_config.format.schema), usage: reply.usage };
};
