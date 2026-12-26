import { handleApi } from './api/routes.js';

export { VisitorCopy } from './copy/visitor-copy.js';
export { DailyUse } from './limits/daily-use.js';
export { EnquiryReader } from './reader/enquiry-reader.js';

// Listed in runWorkerFirst too, see cloudflare.config.ts.
const START_PAGES = ['/', '/en/'];
const PAGES = [...START_PAGES, '/oferta', '/en/quote'];
const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

/** Browsers drop a Secure cookie on plain http, and the visitor would lose the copy after every click. */
const isPlainHttp = ({ protocol, hostname }) => protocol === 'http:' && !LOCAL_HOSTS.includes(hostname);

/** Search engines get the start pages of the public address. A customer's quote and the other addresses of the panel stay out. */
const servePage = async (request, env, { hostname, pathname }) => {
  const page = await env.ASSETS.fetch(request);
  if (START_PAGES.includes(pathname) && hostname === env.PUBLIC_HOST) return page;
  const unlisted = new Response(page.body, page);
  unlisted.headers.set('X-Robots-Tag', 'noindex');
  return unlisted;
};

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (isPlainHttp(url)) {
      url.protocol = 'https:';
      return Response.redirect(url, 308);
    }
    return PAGES.includes(url.pathname) ? servePage(request, env, url) : handleApi(request, env);
  },
};
