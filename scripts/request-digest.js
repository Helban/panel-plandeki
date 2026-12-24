import { createHash } from 'node:crypto';
import { READING_MODEL } from '../src/reader/model.js';
import { requestFor } from '../src/reader/read-message.js';

/** Changes whenever the same message would be read in another way than when its reading was stored. */
export const requestDigest = (message) =>
  createHash('sha256').update(JSON.stringify([READING_MODEL, requestFor(message)])).digest('hex');
