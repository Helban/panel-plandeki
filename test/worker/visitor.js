import { createTestServer } from '@cloudflare/test-server';
import { bindings } from 'cf/config';

export const PUBLIC_HOST = 'panel.test';
export const ORIGIN = `https://${PUBLIC_HOST}`;
export const CHECK_KEY = 'the key of the weekly check';

const LIMITS = { readingsPerCopy: 5, readingsPerAddress: 20, readingsPerDay: 50, copiesPerAddress: 1000, copiesPerDay: 1000, filesPerCopy: 5, filesPerAddress: 10, filesPerDay: 100 };
const TIMEOUTS_MS = { turnstile: 500, upload: 700, count: 500, model: 1000, modelWithDocument: 1000, filePrint: 10_000, file: 20_000 };

/** `services` are the addresses of stand-ins for Turnstile and the Claude API, see stand-ins.js. */
export const startServer = async ({ lifetimeSeconds = 600, limits = {}, timeouts = {}, services = {}, checkKey = CHECK_KEY } = {}) => {
  const server = createTestServer({
    workers: [{
      projectDir: './',
      envOverrides: {
        COPY_LIFETIME_SECONDS: bindings.text(String(lifetimeSeconds)),
        LIMITS: bindings.json({ ...LIMITS, ...limits }),
        TIMEOUTS_MS: bindings.json({ ...TIMEOUTS_MS, ...timeouts }),
        PUBLIC_HOST: bindings.text(PUBLIC_HOST),
        CHECK_KEY: bindings.text(checkKey),
        TURNSTILE_SITE_KEY: bindings.text('1x00000000000000000000AA'),
        TURNSTILE_SECRET: bindings.text('test'),
        TURNSTILE_URL: bindings.text(services.turnstile ?? 'http://127.0.0.1:9/'),
        ANTHROPIC_API_KEY: bindings.text('test'),
        ANTHROPIC_URL: bindings.text(services.anthropic ?? 'http://127.0.0.1:9'),
      },
    }],
  });
  await server.listen();
  return server;
};

let lastAddress = 0;

/** Every visitor has an address of their own, unless a test is about sharing one. */
export const nextAddress = () => {
  lastAddress += 1;
  return `198.51.${Math.floor(lastAddress / 256)}.${lastAddress % 256}`;
};

/** A browser as far as these tests need one: it keeps its cookie and remembers the copy it was shown. */
export const newVisitor = (server, { language } = {}) => {
  const address = nextAddress();
  const visitor = {
    cookie: null,
    shownCopy: null,
    shownRole: null,
    async send(method, path, { body, raw, headers } = {}) {
      const reply = await server.fetch(`${ORIGIN}${path}`, {
        method,
        body: raw ?? (body && JSON.stringify(body)),
        ...(raw instanceof ReadableStream && { duplex: 'half' }),
        headers: {
          Origin: ORIGIN,
          'CF-Connecting-IP': address,
          ...(language && { 'X-Panel-Language': language }),
          ...(visitor.cookie && { Cookie: visitor.cookie }),
          ...(visitor.shownCopy && { 'X-Panel-Copy': visitor.shownCopy }),
          ...(visitor.shownRole && { 'X-Panel-Role': visitor.shownRole }),
          ...headers,
        },
      });
      const setCookie = reply.headers.get('Set-Cookie');
      if (setCookie) visitor.cookie = setCookie.split(';')[0];
      const answer = await reply.json();
      if (reply.ok) Object.assign(visitor, { shownCopy: answer.copy, shownRole: answer.role });
      return { status: reply.status, answer, setCookie };
    },
    open: () => visitor.send('GET', '/api/panel'),
    read: (enquiryId, options) => visitor.send('POST', `/api/enquiries/${enquiryId}/read`, { body: {}, ...options }),
    submit: (submission, options) => visitor.send('POST', '/api/enquiries', { body: { token: 'human', ...submission }, ...options }),
    async submitDocument(document, { message = '', token = 'human' } = {}, headers = {}) {
      const form = new FormData();
      form.append('message', message);
      form.append('document', new Blob([document], { type: 'application/pdf' }), 'zapytanie.pdf');
      // Written out here, so that the request says how long it is, as the one of a browser does.
      const packed = new Response(form);
      return visitor.send('POST', '/api/enquiries/with-document', { raw: await packed.arrayBuffer(), headers: { 'Content-Type': packed.headers.get('Content-Type'), ...(token && { 'X-Human-Token': token }), ...headers } });
    },
    addLine: (enquiryId) => visitor.send('POST', `/api/enquiries/${enquiryId}/lines`),
    removeLine: (lineId) => visitor.send('POST', `/api/lines/${lineId}/remove`),
    match: (lineId, code) => visitor.send('POST', `/api/lines/${lineId}/catalogue`, { body: { code } }),
    correct: (lineId, field, value) => visitor.send('POST', `/api/lines/${lineId}`, { body: { field, value } }),
    prepare: (enquiryId) => visitor.send('POST', `/api/enquiries/${enquiryId}/quote`),
    approve: (number) => visitor.send('POST', `/api/quotes/${number}/approve`),
    as: (role) => visitor.send('POST', '/api/role', { body: { role } }),
    markSeen: (upTo) => visitor.send('POST', '/api/bell', { body: { upTo } }),
    sendQuote: (number) => visitor.send('POST', `/api/quotes/${number}/send`),
    move: (number, stage) => visitor.send('POST', `/api/orders/${number}/stage`, { body: { stage } }),
    setDay: (number, day) => visitor.send('POST', `/api/orders/${number}/day`, { body: { day } }),
    withdraw: (number) => visitor.send('POST', `/api/quotes/${number}/withdraw`),
  };
  return visitor;
};

/** The customer's page: all it has is the link, unless the test gives it a cookie. */
export const openLink = (server, { copyId, secret, cookie }) => {
  const call = async (method, path, headers) => {
    const reply = await server.fetch(`${ORIGIN}/api/customer-quote${path}`, {
      method,
      headers: { Origin: ORIGIN, Authorization: `Bearer ${copyId}.${secret}`, ...(cookie && { Cookie: cookie }), ...headers },
    });
    const isFile = reply.headers.get('Content-Type') === 'application/pdf';
    const answer = isFile ? Buffer.from(await reply.arrayBuffer()) : await reply.json();
    return { status: reply.status, answer, setCookie: reply.headers.get('Set-Cookie'), ...(isFile && { headers: reply.headers }) };
  };
  return {
    open: () => call('GET', ''),
    accept: (headers) => call('POST', '/accept', headers),
    reject: () => call('POST', '/reject'),
    file: (headers) => call('POST', '/file', headers),
  };
};

export const quoteIn = ({ answer }, number) => answer.quotes.find((quote) => quote.number === number);

export const enquiryIn = ({ answer }, id) => answer.enquiries.find((enquiry) => enquiry.id === id);

export const orderIn = ({ answer }, number) => answer.orders.find((order) => order.number === number);

export const statusOf = (opened, id) => enquiryIn(opened, id).status;

export const storageOf = (server, copyId) =>
  server.getWorker('panel-plandeki').getDurableObjectStorage('VisitorCopy', { id: copyId });

export const tablesOf = async (server, copyId) => {
  const storage = await storageOf(server, copyId);
  const tables = await storage.exec("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_%' ESCAPE '\\'");
  return tables.map(({ name }) => name).toSorted();
};
