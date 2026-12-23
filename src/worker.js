import { handleApi } from './api/routes.js';

export { VisitorCopy } from './copy/visitor-copy.js';

export default {
  fetch: (request, env) => handleApi(request, env),
};
