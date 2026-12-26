import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { afterEach, beforeEach, mock, test } from 'node:test';

// Stands in for the base class of the platform, which exists only in the Workers runtime.
const PLATFORM = 'data:text/javascript,export class DurableObject { constructor(ctx, env) { this.env = env; } }';
registerHooks({
  resolve: (name, context, next) => (name === 'cloudflare:workers' ? { url: PLATFORM, shortCircuit: true } : next(name, context)),
});
const { EnquiryReader } = await import('../../src/reader/enquiry-reader.js');

const ENV = { ANTHROPIC_API_KEY: 'test', ANTHROPIC_URL: 'http://127.0.0.1:9', TIMEOUTS_MS: { count: 100, model: 100, modelWithDocument: 100 } };

let asked;
beforeEach(() => {
  asked = mock.method(globalThis, 'fetch', async () => Response.json({ error: 'nobody should ask' }, { status: 500 }));
  mock.method(console, 'error', () => {});
});
afterEach(() => mock.restoreAll());

test('a reader restarted before the paid question never asks about the message without its document', async () => {
  const restarted = new EnquiryReader({}, ENV);
  assert.deepEqual(await restarted.read({ message: '4 sztuki', hasDocument: true, language: 'pl' }), { raw: null, model: null, problem: 'unavailable' });
  assert.equal(asked.mock.callCount(), 0);
  // The control: the same question about a message that came alone does go out.
  await restarted.read({ message: '4 sztuki', hasDocument: false, language: 'pl' });
  assert.equal(asked.mock.callCount(), 1);
});
