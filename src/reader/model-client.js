import Anthropic from '@anthropic-ai/sdk';

/**
 * Puts the document into the finished request instead of letting the library write it there: escaping two megabytes of
 * base64 as JSON, twice, would take most of the CPU time the platform gives to one request. Base64 has nothing to escape.
 */
const fetchWithDocument = (place, documentBytes) => {
  let encoded = null;
  return (url, options) => {
    encoded ??= documentBytes.toBase64();
    const [before, after] = options.body.split(place);
    return fetch(url, { ...options, body: `${before}${encoded}${after}` });
  };
};

/**
 * A client for one enquiry. `document` is what to name in a request in place of the file, or null without one. One paid
 * call for one reserved place: the library must not repeat it on its own.
 */
export const modelClient = (env, documentBytes = null) => {
  const options = { apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_URL, maxRetries: 0 };
  if (!documentBytes) return { client: new Anthropic({ ...options, timeout: env.TIMEOUTS_MS.model }), document: null };
  // Nobody can write it into the message beforehand.
  const place = crypto.randomUUID();
  return {
    client: new Anthropic({ ...options, timeout: env.TIMEOUTS_MS.modelWithDocument, fetch: fetchWithDocument(place, documentBytes) }),
    document: place,
  };
};
