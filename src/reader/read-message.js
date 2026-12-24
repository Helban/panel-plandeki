import Anthropic from '@anthropic-ai/sdk';
import { SOLD_BY_SIZE } from '../domain/catalogue.js';
import { documentInstructions } from './document-instructions.js';
import { readingInstructions } from './instructions.js';
import { matchesSchema } from './matches-schema.js';
import { documentReadingSchema, readingSchema } from './reading-schema.js';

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

const SOLD_CODES = SOLD_BY_SIZE.map(({ code }) => code);

const requestWith = ({ system, schema, content }) => ({
  max_tokens: MAX_TOKENS,
  system,
  output_config: { effort: EFFORT, format: { type: 'json_schema', schema } },
  messages: [{ role: 'user', content }],
});

const tagged = (message) => `<message>\n${message}\n</message>`;

/** A file the model's side cannot open: damaged, or locked with a password. */
export class DocumentError extends Error {
  constructor(cause) {
    super('the document cannot be opened', { cause });
    this.name = 'DocumentError';
    this.isLocked = /password/i.test(cause.message);
  }
}

/**
 * Everything that decides about a reading, apart from the model: a stored reading is valid only for the same one.
 * `document` is a PDF in base64, or null when the message came alone.
 */
export const requestFor = ({ message, document = null }) => (document === null
  ? requestWith({ system: readingInstructions(SOLD_BY_SIZE), schema: readingSchema(SOLD_CODES), content: tagged(message) })
  : requestWith({
    system: documentInstructions(SOLD_BY_SIZE),
    schema: documentReadingSchema(SOLD_CODES),
    content: [
      { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: document } },
      { type: 'text', text: tagged(message) },
    ],
  }));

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

// The API has one code for every bad request. That it is about the file shows only in the place it names.
const isAboutDocument = (error) => error instanceof Anthropic.BadRequestError && error.message.includes('.pdf.source');

/** How long the enquiry is for the model. Free of charge, and it fails for a file that a reading would fail for. */
export const countTokens = async (client, { model, timeout, ...enquiry }) => {
  const { system, messages } = requestFor(enquiry);
  try {
    const { input_tokens: tokens } = await client.messages.countTokens({ model, system, messages }, { timeout });
    return tokens;
  } catch (error) {
    if (isAboutDocument(error)) throw new DocumentError(error);
    if (error instanceof Anthropic.APIError) throw new ReadingError('unavailable', error);
    throw error;
  }
};

/** Reads one message, with the document that came with it. `raw` is exactly what the model wrote. */
export const readMessage = async (client, { model, message, document }) => {
  const request = requestFor({ message, document });
  const reply = await call(client, { model, ...request });
  return { raw: answerOf(reply, request.output_config.format.schema), usage: reply.usage };
};
