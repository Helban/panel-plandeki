// public/_headers covers static files only, so the Worker sets its own.
const BASE_HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex',
};

export const json = (body, { status = 200, cookie } = {}) => {
  const headers = new Headers(BASE_HEADERS);
  if (cookie) headers.append('Set-Cookie', cookie);
  return Response.json(body, { status, headers });
};

/** `browserMs` is what the file has cost out of the daily minutes of Browser Run. */
export const file = (body, { type, browserMs }) => {
  const headers = new Headers({ ...BASE_HEADERS, 'Content-Type': type });
  if (browserMs) headers.set('Server-Timing', `browser;dur=${browserMs}`);
  return new Response(body, { headers });
};

/** An answer the page knows how to explain: `code` is a key in public/js/texts. */
export class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}
