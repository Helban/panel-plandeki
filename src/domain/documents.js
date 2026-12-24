const MAX_BYTES = 2 * 1024 * 1024;
/** What counting the tokens may say before a document is turned away: about five full pages. */
export const MAX_DOCUMENT_TOKENS = 20_000;

const SIGNATURE = '%PDF-';
// Readers of PDF take a file whose signature stands a little later, behind a few stray bytes.
const SIGNATURE_WITHIN = 1024;

/** What is wrong with a file somebody sent, if anything. Whether it opens at all, only the model's side can tell. */
export const checkDocument = (bytes) => {
  if (bytes.length > MAX_BYTES) return { problem: 'documentTooBig' };
  const beginning = new TextDecoder('latin1').decode(bytes.subarray(0, SIGNATURE_WITHIN));
  return beginning.includes(SIGNATURE) ? {} : { problem: 'notPdf' };
};

/** For a request that says how long it is before anybody reads it. */
export const isTooLongFor = (length, { otherFields }) => length > MAX_BYTES + otherFields;
