/** Carries the error code sent by the Worker; the page turns it into a sentence. */
export class PanelError extends Error {
  constructor(code) {
    super(code);
    this.name = 'PanelError';
    this.code = code;
  }
}

const request = async (path, options) => {
  let answer;
  try {
    const reply = await fetch(path, options);
    answer = { ok: reply.ok, body: await reply.json() };
  } catch (error) {
    // Offline, or an answer that is not JSON (an error page of the platform).
    if (error instanceof TypeError || error instanceof SyntaxError) throw new PanelError('unavailable');
    throw error;
  }
  if (!answer.ok) throw new PanelError(answer.body.error);
  return answer.body;
};

let shownCopy = null;
let lastRequest = Promise.resolve();

/**
 * One request at a time. The first change creates the copy, so a second one sent before the reply would
 * create another copy, and one of the two changes would be lost.
 */
const inTurn = (send) => {
  const panel = lastRequest.then(async () => {
    const answer = await send();
    shownCopy = answer.copy;
    return answer;
  });
  // The next request waits for this one to end, however it ends; its caller handles the failure.
  lastRequest = panel.catch(() => {});
  return panel;
};

const post = (path, body = {}) =>
  inTurn(() => request(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      // The copy this tab is showing: the Worker refuses to apply the change to any other one.
      ...(shownCopy && { 'X-Panel-Copy': shownCopy }),
    },
    body: JSON.stringify(body),
  }));

export const fetchPanel = () => inTurn(() => request('/api/panel'));

export const readEnquiry = (enquiryId) => post(`/api/enquiries/${encodeURIComponent(enquiryId)}/read`);

export const correctLine = (lineId, field, value) => post(`/api/lines/${encodeURIComponent(lineId)}`, { field, value });

export const startOver = () => post('/api/start-over');
