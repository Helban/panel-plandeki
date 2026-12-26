import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { READING_MODEL } from '../src/reader/model.js';
import { requestFor } from '../src/reader/read-message.js';

/** The PDF of a sample in base64, or null for a message that came alone. */
export const sampleDocument = (id, { samples }) => {
  const sample = samples.documents[id];
  return sample ? readFileSync(new URL(`../public${sample.file}`, import.meta.url), 'base64') : null;
};

/** Changes whenever the same message, or its document, would be read in another way than when its reading was stored. */
export const requestDigest = (enquiry) =>
  createHash('sha256').update(JSON.stringify([READING_MODEL, requestFor(enquiry)])).digest('hex');
