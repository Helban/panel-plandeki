const MAX_MESSAGE = 6000;
const MIN_SHARED_WORDS = 0.5;

/** Returns the message to read, or the code of what is wrong with it. With a document the message may be empty. */
export const parseMessage = (text, { mayBeEmpty = false } = {}) => {
  if (typeof text !== 'string') return { problem: 'badRequest' };
  const message = text.replaceAll('\r\n', '\n').trim();
  if (message === '' && !mayBeEmpty) return { problem: 'emptyMessage' };
  return message.length > MAX_MESSAGE ? { problem: 'messageTooLong' } : { message };
};

const wordsOf = (text) => new Set(text.toLowerCase().match(/[\p{L}\d]+/gu));

/** A sample with a number changed still comes from the same customer. A text pasted over it does not. */
export const isVariantOf = (message, original) => {
  const originalWords = wordsOf(original);
  return originalWords.intersection(wordsOf(message)).size >= originalWords.size * MIN_SHARED_WORDS;
};
