import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { SAMPLE_MESSAGES } from '../../src/domain/sample-messages.js';
import { documentRefusal, modelReply, readingOf, startStandIns, tarpaulin } from './stand-ins.js';
import { enquiryIn, newVisitor, startServer, storageOf, tablesOf } from './visitor.js';

const PDF = readFileSync('public/dokumenty/oslony-stodoly.pdf');
const COUNTING = '/v1/messages/count_tokens';
const fromDocument = { ...tarpaulin, quantity: 6, sourceText: 'słowa z dokumentu', seenIn: 'DOKUMENT', differences: [] };
const differing = { ...fromDocument, seenIn: 'OBA', differences: [{ field: 'quantity', inMessage: '4 szt.', inDocument: '6 szt.' }] };

let standIns;
let server;
let usualReplies;
before(async () => {
  standIns = await startStandIns();
  standIns.replies.anthropic = () => modelReply(readingOf([fromDocument]));
  usualReplies = { ...standIns.replies };
  server = await startServer({ services: standIns.services, limits: { readingsPerAddress: 1000, readingsPerDay: 1000 } });
});
after(async () => {
  await server.close();
  standIns.close();
});
beforeEach(() => { for (const calls of Object.values(standIns.calls)) calls.length = 0; });
afterEach(() => { Object.assign(standIns.replies, usualReplies); });

const newest = ({ answer }) => answer.enquiries[0];
const pathsAsked = () => standIns.calls.anthropic.map(({ path }) => path);

test('the sample with a document is read from its stored answer, and the two numbers wait for a person', async () => {
  const visitor = newVisitor(server);
  const read = enquiryIn(await visitor.read('oslony-stodoly'), 'oslony-stodoly');
  assert.deepEqual([read.readingOrigin, read.document.isOwn, read.document.pages.length, read.total], ['stored', false, 2, null]);
  const { issues: [difference], isFromDocument } = read.lines[0];
  assert.deepEqual([difference.message.value, difference.document.value, isFromDocument], [4, 6, true]);
  assert.equal(standIns.calls.anthropic.length, 0);

  const sideNet = (pieces) => pieces * (6 * 4500 + 12000);
  const others = 15 * 4500 + 12000 + 2 * (3 * 6200 + 12000);
  for (const pieces of [4, 6]) {
    const chosen = enquiryIn(await visitor.correct('oslony-stodoly-1', 'quantity', pieces), 'oslony-stodoly');
    assert.equal(chosen.total.net, sideNet(pieces) + others);
    assert.equal(chosen.lines[0].issues[0].isOpen, false);
  }
});

test('a file is counted for free first, then read, byte for byte and with the message', async () => {
  const visitor = newVisitor(server);
  const added = newest(await visitor.submitDocument(PDF, { message: 'Zapytanie "w cudzysłowie" $& $1' }));
  assert.deepEqual([added.id, added.readingOrigin, added.document, added.lines[0].isFromDocument], ['nowe-1', 'live', { isOwn: true }, true]);
  assert.deepEqual(added.lines[0].issues, []);
  assert.deepEqual(pathsAsked(), [COUNTING, '/v1/messages']);
  for (const { body } of standIns.calls.anthropic) {
    const [document, text] = body.messages[0].content;
    assert.deepEqual(document.source, { type: 'base64', media_type: 'application/pdf', data: PDF.toString('base64') });
    assert.equal(text.text, '<message>\nZapytanie "w cudzysłowie" $& $1\n</message>');
  }
});

test('nothing of the file stays in the copy', async () => {
  const visitor = newVisitor(server);
  await visitor.submitDocument(PDF);
  const storage = await storageOf(server, visitor.shownCopy);
  const [row] = await storage.exec("SELECT * FROM enquiries WHERE id = 'nowe-1'");
  assert.deepEqual([row.document, row.body, row.subject], ['own', '', 'Plandeki']);
  const everything = JSON.stringify(await Promise.all((await tablesOf(server, visitor.shownCopy)).map((table) => storage.exec(`SELECT * FROM ${table}`))));
  assert.ok(everything.includes('słowa z dokumentu'));
  for (const trace of ['%PDF', PDF.toString('base64').slice(0, 20), 'zapytanie.pdf']) assert.ok(!everything.includes(trace), trace);
  const worker = server.getWorker('panel-plandeki');
  for (const id of await worker.listDurableObjectIds('EnquiryReader')) {
    const kept = await (await worker.getDurableObjectStorage('EnquiryReader', { id })).exec("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_%' ESCAPE '\\'");
    assert.deepEqual(kept, []);
  }
});

test('a choice between two colours and two answers about the installation is saved', async () => {
  standIns.replies.anthropic = () => modelReply(readingOf([{ ...differing, differences: [
    { field: 'color', inMessage: 'szary', inDocument: 'zielony' }, { field: 'installation', inMessage: 'nie', inDocument: 'tak' },
  ] }]));
  const visitor = newVisitor(server);
  const { lines: [line] } = newest(await visitor.submitDocument(PDF));
  assert.deepEqual([line.color, line.installation], ['', null]);
  await visitor.correct('nowe-1-1', 'color', 'zielony');
  const { lines: [chosen], total } = newest(await visitor.correct('nowe-1-1', 'installation', false));
  assert.deepEqual([chosen.color, chosen.installation, total.net], ['zielony', false, 6 * 12 * 4500]);
  for (const color of ['', '   ', 'x'.repeat(61), 7, null]) assert.equal((await visitor.correct('nowe-1-1', 'color', color)).status, 422);
});

const REFUSALS = {
  documentTooBig: { file: Buffer.concat([PDF, Buffer.alloc(2 * 1024 * 1024 + 1 - PDF.length)]), asked: [] },
  notPdf: { file: Buffer.from('PK, a Word document'), asked: [] },
  documentLocked: { counting: documentRefusal('is password protected.'), asked: [COUNTING] },
  documentUnreadable: { counting: documentRefusal('was not valid. (error_code: media_processing_failed)'), asked: [COUNTING] },
  documentTooLong: { counting: { body: { input_tokens: 20_001 } }, asked: [COUNTING] },
};

for (const [error, { file = PDF, counting, asked }] of Object.entries(REFUSALS)) {
  test(`${error}: the reason is told, nothing is paid for and no copy is made`, async () => {
    if (counting) standIns.replies.counting = () => counting;
    const visitor = newVisitor(server);
    const { status, answer } = await visitor.submitDocument(file);
    assert.deepEqual([status, answer, visitor.cookie], [422, { error }, null]);
    assert.deepEqual(pathsAsked(), asked);
  });
}

test('exactly 20 000 tokens go through', async () => {
  standIns.replies.counting = () => ({ body: { input_tokens: 20_000 } });
  assert.equal(newest(await newVisitor(server).submitDocument(PDF)).readingOrigin, 'live');
});

test('a request that says it is too long, or does not say how long it is, is refused unread', async () => {
  const visitor = newVisitor(server);
  // A good file and a long field beside it: only the length of the whole can stop it.
  assert.deepEqual((await visitor.submitDocument(PDF, { message: 'x'.repeat(2.2 * 1024 * 1024) })).answer, { error: 'documentTooBig' });
  const unmeasured = new ReadableStream({ start: (controller) => { controller.enqueue(new Uint8Array(PDF)); controller.close(); } });
  assert.equal((await visitor.send('POST', '/api/enquiries/with-document', { raw: unmeasured, headers: { 'Content-Type': 'multipart/form-data; boundary=x' } })).status, 411);
  assert.equal(standIns.calls.turnstile.length, 0);
});

test('a body that is no form is refused', async () => {
  const { status, answer } = await newVisitor(server).send('POST', '/api/enquiries/with-document', { raw: 'not a form', headers: { 'Content-Type': 'text/plain', 'X-Human-Token': 'human' } });
  assert.deepEqual([status, answer], [422, { error: 'badRequest' }]);
});

test('without a passed check a file is not even counted', async () => {
  const visitor = newVisitor(server);
  assert.deepEqual((await visitor.submitDocument(PDF, { token: 'robot' })).answer, { error: 'notVerified' });
  assert.equal(standIns.calls.anthropic.length, 0);
});

const OUTAGES = {
  'counting is refused for the key': { counting: () => ({ status: 401, body: { type: 'error', error: { type: 'authentication_error', message: 'x' } } }) },
  'the spend limit is reached': { counting: () => ({ status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'You have reached your specified workspace API usage limits' } } }) },
  'counting never answers': { counting: () => new Promise(() => {}) },
  'the model never answers': { anthropic: () => new Promise(() => {}) },
};
for (const [outage, replies] of Object.entries(OUTAGES)) {
  test(`when ${outage}, the file is not blamed and an empty form stands beside it`, async () => {
    Object.assign(standIns.replies, replies);
    const added = newest(await newVisitor(server).submitDocument(PDF, { message: 'Mail' }));
    assert.deepEqual([added.readingOrigin, added.readingProblem, added.document, added.lines.length], ['manual', 'unavailable', { isOwn: true }, 1]);
  });
}

const readersUsed = async () => (await server.getWorker('panel-plandeki').listDurableObjectIds('EnquiryReader')).length;

test('nobody takes a file over from a visitor who has not passed the check', async () => {
  const before = await readersUsed();
  for (const token of ['robot', null]) assert.equal((await newVisitor(server).submitDocument(Buffer.from('no PDF at all'), { token })).answer.error, 'notVerified');
  assert.equal(await readersUsed(), before);
});

test('a file that takes for ever to arrive is given up', { timeout: 5000 }, async () => {
  const { host, hostname, port } = new URL(String((await server.listen()).url));
  const connection = connect(port, hostname);
  connection.write([
    'POST /api/enquiries/with-document HTTP/1.1', `Host: ${host}`, `Origin: http://${host}`, 'X-Human-Token: human',
    'Content-Type: multipart/form-data; boundary=x', 'Content-Length: 100000', '', '--x', '',
  ].join('\r\n'));
  // Nothing more is ever sent.
  const [answer] = await once(connection, 'data');
  connection.destroy();
  assert.match(String(answer), /^HTTP\/1\.1 422 [^]*uploadTooSlow/);
});

test('a reader restarted on the way never asks about the message without its document', async () => {
  const worker = server.getWorker('panel-plandeki');
  // Between the two questions a new visitor gets a copy. That moment is short, so it is tried at several, and one run may miss
  // it. The older readers are no longer running and cannot be stopped.
  const evictions = [];
  const evictAll = async (delay) => {
    await sleep(delay);
    const ids = await worker.listDurableObjectIds('EnquiryReader');
    return Promise.allSettled(ids.map((id) => worker.evictDurableObject('EnquiryReader', { id })));
  };
  for (const delay of [1, 2, 3, 4, 5, 6, 8, 10]) {
    standIns.replies.counting = () => {
      evictions.push(evictAll(delay));
      return usualReplies.counting();
    };
    await newVisitor(server).submitDocument(PDF);
  }
  assert.ok((await Promise.all(evictions)).flat().some(({ status }) => status === 'fulfilled'));
  for (const { body } of standIns.calls.anthropic) assert.equal(body.messages[0].content[0].type, 'document');
});

test('a worn out copy pays for no reading', async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  await (await storageOf(server, visitor.shownCopy)).exec('UPDATE meta SET rows_written = 1000');
  assert.deepEqual((await visitor.submitDocument(PDF)).answer, { error: 'tooManyChanges' });
  assert.deepEqual(pathsAsked(), [COUNTING]);
});

test('a paid reading gets in, although the copy has filled up and the role has changed meanwhile', async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  const storage = await storageOf(server, visitor.shownCopy);
  standIns.replies.anthropic = async () => {
    await storage.exec("UPDATE meta SET rows_written = 1000, role = 'crew'");
    return usualReplies.anthropic();
  };
  assert.equal((await visitor.submitDocument(PDF)).status, 200);
  assert.deepEqual(await storage.exec("SELECT origin FROM readings WHERE enquiry_id = 'nowe-1'"), [{ origin: 'live' }]);
});

test('whoever types by hand keeps the file, and the message may be empty', async () => {
  const visitor = newVisitor(server);
  const added = newest(await visitor.submit({ message: '', byHand: true, hasDocument: true, token: null }));
  assert.deepEqual([added.subject, added.document, added.lines.length], ['Zapytanie z pliku PDF', { isOwn: true }, 1]);
  assert.deepEqual((await visitor.submit({ message: '', hasDocument: true })).answer, { error: 'emptyMessage' });
});

test('the message of the sample alone does not get the answer that needed its document', async () => {
  const added = newest(await newVisitor(server).submit({ message: SAMPLE_MESSAGES['oslony-stodoly'] }));
  assert.deepEqual([added.readingOrigin, added.document], ['live', null]);
});

test('quick repeated files are held back before they are counted', async () => {
  const visitor = newVisitor(server);
  let last;
  for (let reading = 0; reading < 7; reading++) last = await visitor.submitDocument(PDF);
  assert.ok(pathsAsked().filter((path) => path === COUNTING).length <= 6);
  assert.deepEqual([last.status, last.answer], [503, { error: 'readingUnavailable' }]);
});

test('while Turnstile gives no answer, nobody takes a file over', async () => {
  const before = await readersUsed();
  for (const turnstile of [() => new Promise(() => {}), () => ({ status: 500, body: { success: false, 'error-codes': ['internal-error'] } })]) {
    standIns.replies.turnstile = turnstile;
    const visitor = newVisitor(server);
    const { status, answer } = await visitor.submitDocument(PDF);
    assert.deepEqual([status, answer, visitor.cookie], [503, { error: 'readingUnavailable' }, null]);
  }
  assert.equal(await readersUsed(), before);
});
