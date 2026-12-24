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

/**
 * Reads one enquiry and is never used again. It keeps nothing: the file stays in memory between the free question how long it
 * is and the paid reading. The work is done here and not in the Worker, because packing two megabytes takes tens of
 * milliseconds of CPU time. The free plan gives the Worker ten for a request, and an object thirty seconds.
 */
export class EnquiryReader extends DurableObject {
  #documentBytes = null;

  /** Takes over a form with a file. Returns the other fields, or the code of what is wrong with the file. */
  async open(body, type) {
    const form = await formIn(body, type);
    const file = form?.get('document');
    if (!(file instanceof File)) return { problem: 'badRequest' };
    this.#documentBytes = new Uint8Array(await file.arrayBuffer());
    return { text: form.get('message'), token: form.get('token'), ...checkDocument(this.#documentBytes) };
  }

  /** Free of charge, and it shows whether the file opens at all. */
  async count(message) {
    const { client, document } = modelClient(this.env, this.#documentBytes);
    try {
      return { tokens: await countTokens(client, { model: READING_MODEL, timeout: this.env.TIMEOUTS_MS.count, message, document }) };
    } catch (error) {
      if (error instanceof DocumentError && error.isLocked) return { problem: 'documentLocked' };
      if (error instanceof DocumentError) return { problem: 'documentUnreadable' };
      if (!(error instanceof ReadingError)) throw error;
      logFailure(error);
      return { tokens: null };
    }
  }

  /** What the model wrote, or `problem`: why there is nothing to show. */
  async read(message) {
    const { client, document } = modelClient(this.env, this.#documentBytes);
    try {
      const { raw } = await readMessage(client, { model: READING_MODEL, message, document });
      return { raw, model: READING_MODEL, problem: null };
    } catch (error) {
      if (!(error instanceof ReadingError)) throw error;
      logFailure(error);
      return { raw: null, model: null, problem: error.code };
    }
  }
}
