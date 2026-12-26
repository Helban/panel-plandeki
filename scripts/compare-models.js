// Reads the invented enquiries with each model and compares the readings with the key.
// Usage: ANTHROPIC_API_KEY=... node scripts/compare-models.js <language> <results.json> [rounds] [documents]
//        With "documents" the enquiries are the ones with a PDF, see documents.js in eval/.
//        node scripts/compare-models.js <language> --grade <results.json>     grades saved readings again, without calling the API
import { readFileSync, writeFileSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { gradeReading } from '../eval/grade.js';
import { editionIn, LANGUAGES } from '../src/editions/index.js';
import { ReadingError, readMessage } from '../src/reader/read-message.js';

// US dollars for a million tokens, https://platform.claude.com/docs/en/about-claude/pricing
const PRICES = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-sonnet-5-6': { input: 2, output: 10 },
};
const AT_ONCE = 14;
const TIMEOUT_MS = 120_000;

const [language, first, second, subject] = process.argv.slice(2);
if (!LANGUAGES.includes(language)) throw new Error(`Give the language, one of ${LANGUAGES.join(', ')}`);
if (!first) throw new Error('Give the file for the results');
const edition = editionIn(language);
const { ENQUIRIES, longEnquiry } = await import(`../eval/${language}/enquiries.js`);
const { DOCUMENT_ENQUIRIES } = await import(`../eval/${language}/documents.js`);
const LONG = [15, 30].map(longEnquiry);
const ALL = [...ENQUIRIES, ...DOCUMENT_ENQUIRIES, ...LONG];

const documentOf = ({ pages, id }) => (pages ? readFileSync(new URL(`../eval/${language}/pdf/${id}.pdf`, import.meta.url), 'base64') : null);

/** How many times a careful reader of this enquiry would say that there are two values. */
const toTell = ({ items, conflict, isArguable }) => {
  if (isArguable) return 0;
  return items.filter(({ between }) => between).length || Number(Boolean(conflict));
};

const readTimed = async (client, { model, enquiry, round }) => {
  const startedAt = performance.now();
  const job = { model, id: enquiry.id, round };
  try {
    const { raw, usage } = await readMessage(client, { model, message: enquiry.text, document: documentOf(enquiry), edition });
    return { ...job, ms: Math.round(performance.now() - startedAt), raw, input: usage.input_tokens, output: usage.output_tokens };
  } catch (error) {
    if (!(error instanceof ReadingError)) throw error;
    return { ...job, ms: Math.round(performance.now() - startedAt), failure: `${error.code} ${error.cause?.message ?? ''}`.trim() };
  }
};

const readAll = async (rounds, isAboutDocuments) => {
  const client = new Anthropic({ maxRetries: 0, timeout: TIMEOUT_MS });
  const [usual, long] = isAboutDocuments ? [DOCUMENT_ENQUIRIES, []] : [ENQUIRIES, LONG];
  const jobs = Object.keys(PRICES).flatMap((model) => [
    ...Array.from({ length: rounds }, (_, round) => usual.map((enquiry) => ({ model, enquiry, round }))).flat(),
    ...long.map((enquiry) => ({ model, enquiry, round: 0 })),
  ]);
  const readings = [];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) readings.push(await readTimed(client, job));
  }));
  return readings;
};

const costOf = ({ model, input = 0, output = 0 }) => (input * PRICES[model].input + output * PRICES[model].output) / 1e6;
const sumOf = (numbers) => numbers.reduce((sum, number) => sum + number, 0);
const percentile = (numbers, part) => numbers.toSorted((a, b) => a - b)[Math.ceil(numbers.length * part) - 1];

const isLong = (id) => LONG.some((enquiry) => enquiry.id === id);

const report = (model, readings) => {
  const graded = readings
    .filter(({ raw }) => raw)
    .map((reading) => ({ ...reading, ...gradeReading(ALL.find(({ id }) => id === reading.id), reading.raw, edition) }));
  const usual = graded.filter(({ id }) => !isLong(id));
  const times = usual.map(({ ms }) => ms);
  const seconds = (part) => (percentile(times, part) / 1000).toFixed(1);
  console.log(`\n${model}: ${usual.length} readings, ${sumOf(usual.map(({ values }) => values))} values`);
  console.log(`  wrong without a mark: ${sumOf(usual.map(({ silent }) => silent.length))}, in ${usual.filter(({ silent }) => silent.length).length} readings`);
  console.log(`  two values, not told: ${sumOf(usual.map(({ untold }) => untold.length))} of ${sumOf(usual.map(({ id }) => toTell(ALL.find((enquiry) => enquiry.id === id))))}`);
  console.log(`  wrong with a mark: ${sumOf(usual.map(({ marked }) => marked.length))}, needless marks: ${sumOf(usual.map(({ needless }) => needless.length))}`);
  console.log(`  time: median ${seconds(0.5)} s, 95% within ${seconds(0.95)} s, longest ${seconds(1)} s`);
  console.log(`  cost of one reading: ${(sumOf(usual.map(costOf)) / usual.length).toFixed(5)} USD, all calls ${sumOf(readings.map(costOf)).toFixed(3)} USD`);
  for (const { id, round, silent, untold, marked, needless } of graded.filter((grade) => [grade.silent, grade.untold, grade.marked, grade.needless].some(({ length }) => length))) {
    console.log(`    ${id} #${round + 1}: silent [${silent.join('; ')}] untold [${untold.join('; ')}] marked [${marked.join('; ')}] needless [${needless.join('; ')}]`);
  }
  for (const { id, ms, input, output } of graded.filter((grade) => isLong(grade.id))) console.log(`    ${id}: ${ms} ms, ${input} + ${output} tokens`);
  for (const { id, ms, failure } of readings.filter((reading) => reading.failure)) console.log(`    ${id}: ${ms} ms, NOT READ, ${failure}`);
};

const isGradingOnly = first === '--grade';
if (!isGradingOnly) writeFileSync(first, JSON.stringify(await readAll(Number(second ?? 1), subject === 'documents'), null, 1));
const readings = JSON.parse(readFileSync(isGradingOnly ? second : first, 'utf8'));
for (const model of Object.keys(PRICES)) report(model, readings.filter((reading) => reading.model === model));
