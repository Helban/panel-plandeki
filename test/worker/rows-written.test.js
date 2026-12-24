import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { modelReply, readingOf, startStandIns, tarpaulin } from './stand-ins.js';
import { newVisitor, startServer, storageOf } from './visitor.js';

const MAX_ROWS_WRITTEN = 1000;
const ROWS_A_DAY = 100_000;
const COPIES_OF_ONE_ADDRESS = 50;

let standIns;
let server;
before(async () => {
  standIns = await startStandIns();
  server = await startServer({ services: standIns.services });
});
after(async () => {
  await server.close();
  standIns.close();
});

const rowsOf = async (visitor) => {
  const [{ rows_written: rows }] = await (await storageOf(server, visitor.shownCopy)).exec('SELECT rows_written FROM meta');
  return rows;
};

test('a change counts as many rows as it writes', async () => {
  const visitor = newVisitor(server);
  await visitor.submit({ message: 'Zapytanie', byHand: true });
  const before = await rowsOf(visitor);
  // The line, the event, the note about the change and the alarm.
  await visitor.correct('nowe-1-1', 'quantity', 2);
  assert.equal(await rowsOf(visitor) - before, 4);
  await visitor.correct('nowe-1-1', 'quantity', 2);
  assert.equal(await rowsOf(visitor) - before, 4, 'a change that changes nothing');
});

test('big quotes prepared and deleted without end stop at the limit of rows, far below that of the platform', async () => {
  const visitor = newVisitor(server);
  standIns.replies.anthropic = () => modelReply(readingOf(Array(40).fill(tarpaulin)));
  await visitor.submit({ message: 'Czterdzieści pozycji' });
  let last;
  let quotes = 0;
  for (; last?.status !== 422; quotes++) {
    last = await visitor.prepare('nowe-1');
    if (last.status === 200) last = await visitor.withdraw(last.answer.enquiries[0].quote.number);
  }
  assert.ok(quotes > 5 && quotes < 15, `${quotes} quotes`);
  assert.deepEqual(last.answer, { error: 'tooManyChanges' });
  const rows = await rowsOf(visitor);
  assert.ok(rows >= MAX_ROWS_WRITTEN && rows < MAX_ROWS_WRITTEN + 100, String(rows));
  assert.ok(COPIES_OF_ONE_ADDRESS * rows < ROWS_A_DAY * 0.6);
});

test('the whole way from the message to a finished order leaves most of the rows', async () => {
  const visitor = newVisitor(server);
  await visitor.read('wiata');
  const made = await rowsOf(visitor);
  await visitor.correct('wiata-2', 'heightMm', 3000);
  const { answer: { enquiries } } = await visitor.prepare('wiata');
  await visitor.sendQuote(enquiries[0].quote.number);
  await visitor.as('crew');
  const rows = await rowsOf(visitor);
  assert.ok(rows < 180, `${rows}, of them ${made} for the copy itself`);
});
