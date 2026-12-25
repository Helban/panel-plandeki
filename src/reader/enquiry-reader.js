import { DurableObject } from 'cloudflare:workers';
import { checkDocument } from '../domain/documents.js';
import { modelClient } from './model-client.js';
import { READING_MODEL } from './model.js';
import { countTokens, DocumentError, ReadingError, readMessage } from './read-message.js';

const logFailure = (error) => console.error(JSON.stringify({
  message: 'live reading failed',
  error: String(error),
  cause: error.cause ? `${error.cause.name} ${error.cause.status ?? ''}`.trim() : null,
}));

const formIn = async (body, type) => {
  try {
    return await new Response(body, { headers: { 'Content-Type': type } }).formData();
  } catch (error) {
    if (error instanceof TypeError) return null;
    throw error;
  }
};

/** A running object uses up a daily allowance of time, so nobody may keep one waiting. An abort signal would not end a silence. */
const within = (timeout, promise, whenLate) => {
  const { promise: late, resolve } = Promise.withResolvers();
  const timer = setTimeout(resolve, timeout, whenLate);
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};
const LATE = Symbol('late');

/**
 * Reads one enquiry and is never used again. It stores nothing: the file stays in memory between the free question how long it
 * is and the paid reading. The work is done here and not in the Worker, because packing two megabytes takes tens of
 * milliseconds of CPU time. The free plan gives the Worker ten for a request, and an object thirty seconds.
 */
export class EnquiryReader extends DurableObject {
  #documentBytes = null;

  /** Takes over a form with a file. Returns its text, or the code of what is wrong, also when it is not all here in time. */
  async open(body, type) {
    const form = await within(this.env.TIMEOUTS_MS.upload, formIn(body, type), LATE);
    if (form === LATE) return { problem: 'uploadTooSlow' };
    const file = form?.get('document');
    if (!(file instanceof File)) return { problem: 'badRequest' };
    const documentBytes = new Uint8Array(await file.arrayBuffer());
    const { problem } = checkDocument(documentBytes);
    if (problem) return { problem };
    this.#documentBytes = documentBytes;
    return { text: form.get('message') };
  }

  /** Free of charge, and it shows whether the file opens at all. */
  async count(enquiry) {
    try {
      const tokens = await this.#ask(enquiry, (client, question) => countTokens(client, { timeout: this.env.TIMEOUTS_MS.count, ...question }));
      return { tokens };
    } catch (error) {
      if (error instanceof DocumentError && error.isLocked) return { problem: 'documentLocked' };
      if (error instanceof DocumentError) return { problem: 'documentUnreadable' };
      if (!(error instanceof ReadingError)) throw error;
      logFailure(error);
      return { tokens: null };
    }
  }

  /** What the model wrote, or `problem`: why there is nothing to show. */
  async read(enquiry) {
    try {
      const { raw } = await this.#ask(enquiry, readMessage);
      return { raw, model: READING_MODEL, problem: null };
    } catch (error) {
      if (!(error instanceof ReadingError)) throw error;
      logFailure(error);
      return { raw: null, model: null, problem: error.code };
    } finally {
      this.#documentBytes = null;
    }
  }

  #ask({ message, hasDocument }, ask) {
    // An object can be restarted between two calls. Without its file the message would be read as if it had come alone.
    if (hasDocument && !this.#documentBytes) throw new ReadingError('unavailable', new Error('the file is gone'));
    const { client, document } = modelClient(this.env, this.#documentBytes);
    return ask(client, { model: READING_MODEL, message, document });
  }
}
