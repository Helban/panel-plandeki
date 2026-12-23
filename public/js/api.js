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

const post = (path, shownCopy, body = {}) =>
  request(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      // The copy this tab is showing: the Worker refuses to apply the change to any other one.
      ...(shownCopy && { 'X-Panel-Copy': shownCopy }),
    },
    body: JSON.stringify(body),
  });

export const fetchPanel = () => request('/api/panel');

export const changeEnquiryStatus = (shownCopy, enquiryId, status) =>
  post(`/api/enquiries/${encodeURIComponent(enquiryId)}/status`, shownCopy, { status });

export const startOver = () => post('/api/start-over', null);
