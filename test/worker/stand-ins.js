import { createServer } from 'node:http';

const bodyOf = async (request) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString());
};

const listen = async (answer) => {
  const calls = [];
  const server = createServer(async (request, reply) => {
    const call = { path: request.url, headers: request.headers, body: await bodyOf(request) };
    calls.push(call);
    const { status = 200, body } = await answer(call);
    reply.writeHead(status, { 'Content-Type': 'application/json' });
    reply.end(JSON.stringify(body));
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  const close = () => {
    server.closeAllConnections();
    server.close();
  };
  return { address: `http://127.0.0.1:${server.address().port}`, calls, close };
};

export const tarpaulin = {
  sourceText: '12 sztuk 4 x 3 m', name: 'Plandeka', catalogueCode: 'PL-650', quantity: 12, quantityUnit: 'szt.', width: 4,
  widthUnit: 'm', height: 3, heightUnit: 'm', color: 'szary', eyeletSpacing: 50, eyeletUnit: 'cm', conflict: '', installation: true,
};

export const readingOf = (items, header = {}) => ({
  subject: 'Plandeki', customer: { company: '', person: '', email: '', phone: '', taxId: '' }, address: '', deadline: '', items, ...header,
});

export const modelReply = (reading, { stopReason = 'end_turn' } = {}) => ({
  body: {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'stand-in',
    content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: JSON.stringify(reading) }],
    stop_reason: stopReason,
    usage: { input_tokens: 1, output_tokens: 1 },
  },
});

/** What the Claude API says about a file it cannot open, word for word. */
export const documentRefusal = (reason) => ({
  status: 400,
  body: { type: 'error', error: { type: 'invalid_request_error', message: `messages.0.content.0.pdf.source.base64.data: The PDF specified ${reason}` } },
});

const COUNTING = '/v1/messages/count_tokens';

/** The two outside services. A test changes `replies` to make them answer in another way. */
export const startStandIns = async () => {
  const replies = {
    turnstile: ({ body }) => ({ body: body.response === 'human' ? { success: true } : { success: false, 'error-codes': ['invalid-input-response'] } }),
    anthropic: () => modelReply(readingOf([tarpaulin])),
    counting: () => ({ body: { input_tokens: 5000 } }),
  };
  const turnstile = await listen((call) => replies.turnstile(call));
  const anthropic = await listen((call) => (call.path === COUNTING ? replies.counting(call) : replies.anthropic(call)));
  return {
    replies,
    calls: { turnstile: turnstile.calls, anthropic: anthropic.calls },
    services: { turnstile: turnstile.address, anthropic: anthropic.address },
    close: () => {
      turnstile.close();
      anthropic.close();
    },
  };
};
