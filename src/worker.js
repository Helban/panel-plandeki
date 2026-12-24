import { handleApi } from './api/routes.js';

export { VisitorCopy } from './copy/visitor-copy.js';
export { DailyUse } from './limits/daily-use.js';

// Listed in runWorkerFirst too, see cloudflare.config.ts.
const PAGES = ['/', '/oferta'];
const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

/** Browsers drop a Secure cookie on plain http, and the visitor would lose the copy after every click. */
const isPlainHttp = ({ protocol, hostname }) => protocol === 'http:' && !LOCAL_HOSTS.includes(hostname);

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (isPlainHttp(url)) {
      url.protocol = 'https:';
      return Response.redirect(url, 308);
    }
    return PAGES.includes(url.pathname) ? env.ASSETS.fetch(request) : handleApi(request, env);
  },
};
