import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ROLES as SHOWN_ROLES } from '../../public/js/role-switch.js';
import en from '../../public/js/texts/en.js';
import pl from '../../public/js/texts/pl.js';
import { needsApproval } from '../../src/domain/quote.js';
import { ROLES } from '../../src/domain/roles.js';
import { samplePanel } from '../../src/domain/sample-data.js';
import { editionIn, LANGUAGES } from '../../src/editions/index.js';

const TEXTS = { pl, en };

const sources = (directory) => readdirSync(directory, { recursive: true })
  .filter((file) => file.endsWith('.js'))
  .map((file) => readFileSync(`${directory}/${file}`, 'utf8'))
  .join('\n');

/** The names on the way to every text, and what stands at the end: a sentence, a function of so many values, a list. */
const outlineOf = (group, place = '') => Object.entries(group).flatMap(([name, text]) => {
  const here = `${place}${name}`;
  if (text !== null && typeof text === 'object' && !Array.isArray(text) && !(text instanceof RegExp)) return outlineOf(text, `${here}.`);
  return [`${here} ${typeof text === 'function' ? `function of ${text.length}` : text.constructor.name}`];
});

test('the languages have the same texts, one for one', () => {
  assert.deepEqual(Object.keys(TEXTS).toSorted(), LANGUAGES.toSorted());
  const [polish, english] = [pl, en].map((texts) => outlineOf(texts));
  assert.ok(polish.length > 300);
  assert.deepEqual(polish.filter((text) => !english.includes(text)), [], 'only in Polish');
  assert.deepEqual(english.filter((text) => !polish.includes(text)), [], 'only in English');
  assert.equal(en.csv.columns.length, pl.csv.columns.length);
});

/** Every sentence the texts can make, the functions called with marks in place of their values. */
const sentencesOf = (group) => Object.values(group).flatMap((text) => {
  if (typeof text === 'function') return [text(...['A', 'B', 'C'].slice(0, text.length || 1).map((mark) => (text.toString().startsWith('({') ? { amount: mark, unit: mark, price: mark, quantity: mark } : mark)))];
  return typeof text === 'object' && !(text instanceof RegExp) ? sentencesOf(text) : [text];
});

test('no Polish is left among the English texts, and no dash nobody types', () => {
  const english = sentencesOf(en).filter((text) => typeof text === 'string');
  assert.ok(english.length > 300);
  assert.deepEqual(english.filter((text) => /[ąćęłńóśźż„—]|zł|PLN|Wichura/i.test(text)), []);
  assert.ok(sentencesOf(pl).some((text) => /zł/.test(text)), 'the control');
});

test('the amounts and the tax in the sentences are the ones the Worker counts with', () => {
  assert.deepEqual([pl.vat, en.vat], ['pl', 'en'].map((language) => `VAT ${editionIn(language).vatPercent}%`));
  const now = Date.parse('2026-12-24T23:30Z');
  for (const language of LANGUAGES) {
    const inTexts = new Intl.DateTimeFormat('sv-SE', { timeZone: TEXTS[language].numbers.timeZone }).format(now);
    assert.equal(inTexts, editionIn(language).dayOf(now), language);
  }
});

for (const [language, texts] of Object.entries(TEXTS)) test(`every status, reading origin and issue the Worker can send has a text: ${language}`, () => {
  const { enquiries } = samplePanel(0, editionIn(language));
  for (const { status, readingOrigin } of enquiries) {
    assert.ok(texts.statuses[status], status);
    if (readingOrigin) assert.ok(texts.readingOrigins[readingOrigin], readingOrigin);
  }
  const named = readFileSync('src/domain/line-issues.js', 'utf8').matchAll(/kind: ([^,}]+)/g);
  const kinds = [...named].flatMap(([, choice]) => choice.match(/'\w+'/g)).map((kind) => kind.slice(1, -1));
  assert.deepEqual([...new Set(kinds)].toSorted(), Object.keys(texts.issues).toSorted());
});

const texts = pl;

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
  const LIMITS = { pl: [500_000, /5\u00a0000 zł netto/], en: [250_000, /£2,500 net/] };
  for (const [language, [limit, named]] of Object.entries(LIMITS)) {
    assert.deepEqual([limit, limit + 1].map((net) => needsApproval({ net }, editionIn(language))), [false, true]);
    const { quoteState, errors } = TEXTS[language];
    for (const sentence of [quoteState.waiting, errors.needsApproval]) assert.match(sentence, named);
  }
});

const QUOTED = { pl: /„([^”]+)”/g, en: /“([^”]+)”/g };

for (const [language, texts] of Object.entries(TEXTS)) test(`every button the steps name is called that on the screen: ${language}`, () => {
  const labels = [
    texts.readEnquiry, texts.showMissing, texts.prepareQuote, texts.sendQuote, texts.viewAsCustomer, texts.seeAsOwner, texts.approveQuote, texts.move, texts.acceptQuote,
  ];
  const { press, ...crew } = texts.guide.steps.crew;
  const sentences = [...Object.values({ ...texts.guide.steps, crew }).flatMap(Object.values), texts.demoBar.sent];
  const named = sentences.flatMap((sentence) => [...sentence.matchAll(QUOTED[language])].map((match) => match[1]));
  assert.ok(named.length >= 8);
  for (const name of named) assert.ok(labels.includes(name), name);
  assert.equal(press('A'), { pl: 'Naciśnij „A”.', en: 'Press “A”.' }[language]);
});
