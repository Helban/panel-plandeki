import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ROLES as SHOWN_ROLES } from '../../public/js/role-switch.js';
import texts from '../../public/js/texts/pl.js';
import { needsApproval } from '../../src/domain/quote.js';
import { ROLES } from '../../src/domain/roles.js';
import { samplePanel } from '../../src/domain/sample-data.js';

const sources = (directory) => readdirSync(directory, { recursive: true })
  .filter((file) => file.endsWith('.js'))
  .map((file) => readFileSync(`${directory}/${file}`, 'utf8'))
  .join('\n');

test('every status, reading origin and issue the Worker can send has a text', () => {
  const { enquiries } = samplePanel(0);
  for (const { status, readingOrigin } of enquiries) {
    assert.ok(texts.statuses[status], status);
    if (readingOrigin) assert.ok(texts.readingOrigins[readingOrigin], readingOrigin);
  }
  const named = readFileSync('src/domain/line-issues.js', 'utf8').matchAll(/kind: ([^,}]+)/g);
  const kinds = [...named].flatMap(([, choice]) => choice.match(/'\w+'/g)).map((kind) => kind.slice(1, -1));
  assert.deepEqual([...new Set(kinds)].toSorted(), Object.keys(texts.issues).toSorted());
});

test('every way a live reading can fail has a sentence', () => {
  const failures = [...sources('src').matchAll(/(?:typedByHand|new ReadingError)\('(\w+)'/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(failures)].toSorted(), Object.keys(texts.readingProblems).toSorted());
});

test('every event the Worker can record has a sentence', () => {
  const named = [...sources('src').matchAll(/'((?:enquiry|quote|draft|day|stage|line)[A-Z]\w+)'/g)].map((match) => match[1]);
  const kinds = [...new Set(named)].filter((name) => !(name in texts.errors));
  assert.ok(kinds.length >= 10, kinds.join(', '));
  for (const kind of kinds) assert.ok(kind === 'lineCorrected' || texts.history[kind], kind);
});

test('every error code the Worker sends has a sentence, and no sentence is left over', () => {
  const worker = sources('src');
  const sent = [
    ...worker.matchAll(/new ApiError\(\d+, '(\w+)'\)/g),
    ...worker.matchAll(/error: '(\w+)'/g),
    ...worker.matchAll(/refused\('(\w+)'\)/g),
    ...worker.matchAll(/problem: '(\w+)'/g),
    ...worker.matchAll(/new Refusal\('(\w+)'\)/g),
  ].map((match) => match[1]);
  const explained = new Set([texts.errors, texts.customerErrors, texts.quoteFile.problems].flatMap(Object.keys));
  assert.deepEqual([...new Set(sent)].toSorted(), [...explained].toSorted());
});

test('every state of a quote has its texts', () => {
  const keysOf = (group) => Object.keys(group).toSorted();
  const statuses = ['accepted', 'draft', 'rejected', 'sent', 'waiting', 'withdrawn'];
  assert.deepEqual(keysOf(texts.quoteState), [...statuses, 'approved'].toSorted());
  for (const group of ['quoteStatuses', 'quoteOnList']) assert.deepEqual(keysOf(texts[group]), statuses, group);
  assert.deepEqual(keysOf(texts.lastQuote), ['rejected', 'withdrawn']);
  assert.deepEqual(keysOf(texts.answerGiven), ['accepted', 'rejected']);
  assert.deepEqual(keysOf(texts.demoBar), ['accepted', 'back', 'rejected', 'sent']);
});

test('every role has its name and its bell, and the sentences name the real limit', () => {
  assert.deepEqual(SHOWN_ROLES, ROLES);
  assert.deepEqual(Object.keys(texts.actors).toSorted(), [...ROLES, 'customer'].toSorted());
  assert.deepEqual(Object.keys(texts.bell.about).toSorted(), ROLES.toSorted());
  const LIMIT = 500_000;
  assert.deepEqual([needsApproval({ net: LIMIT }), needsApproval({ net: LIMIT + 1 })], [false, true]);
  for (const sentence of [texts.quoteState.waiting, texts.errors.needsApproval]) assert.match(sentence, /5\u00a0000 zł netto/);
});

test('every button the steps name is called that on the screen', () => {
  const labels = [
    texts.readEnquiry, texts.showMissing, texts.prepareQuote, texts.sendQuote, texts.viewAsCustomer, texts.seeAsOwner, texts.approveQuote, texts.move, texts.acceptQuote,
  ];
  const { press, ...crew } = texts.guide.steps.crew;
  const sentences = [...Object.values({ ...texts.guide.steps, crew }).flatMap(Object.values), texts.demoBar.sent];
  const named = sentences.flatMap((sentence) => [...sentence.matchAll(/„([^”]+)”/g)].map((match) => match[1]));
  assert.ok(named.length >= 8);
  for (const name of named) assert.ok(labels.includes(name), name);
  assert.equal(press('W szyciu'), 'Naciśnij „W szyciu”.');
});
