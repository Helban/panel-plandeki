const TOO_MANY_REQUESTS = 429;
// The free plan starts one file every ten seconds, for everybody together. Whoever comes second waits for a turn.
const LONGEST_TURN_SECONDS = 10;
const PDF_TYPE = 'application/pdf';

const seconds = (amount) => new Promise((resolve) => { setTimeout(resolve, amount * 1000); });

const secondsToWait = (reply) => {
  const wait = reply.status === TOO_MANY_REQUESTS ? Number(reply.headers.get('Retry-After') ?? NaN) : NaN;
  return wait <= LONGEST_TURN_SECONDS ? wait : null;
};

/** The reply of Browser Run to `html` printed on A4. Throws unless it is a file. */
export const printedPage = async (browser, { html, timeoutMs }) => {
  const print = () => browser.quickAction('pdf', {
    html,
    waitForSelector: { selector: 'body.is-ready' },
    pdfOptions: { format: 'a4' },
    actionTimeout: timeoutMs,
  });
  let reply = await print();
  const wait = secondsToWait(reply);
  if (wait !== null) {
    await reply.body?.cancel();
    await seconds(wait);
    reply = await print();
  }
  if (reply.ok && reply.headers.get('Content-Type')?.startsWith(PDF_TYPE)) return reply;
  const retryAfter = reply.headers.get('Retry-After');
  throw new Error(`Browser Run answered ${reply.status}, retry after ${retryAfter}: ${(await reply.text()).slice(0, 200)}`);
};
