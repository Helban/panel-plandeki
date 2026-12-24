// Reads the invented enquiries with each model and compares the readings with the key.
// Usage: ANTHROPIC_API_KEY=... node scripts/compare-models.js <results.json> [rounds]
//        node scripts/compare-models.js --grade <results.json>     grades saved readings again, without calling the API
import { readFileSync, writeFileSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { ENQUIRIES, longEnquiry } from '../eval/enquiries.js';
import { gradeReading } from '../eval/grade.js';
import { ReadingError, readMessage } from '../src/reader/read-message.js';

// US dollars for a million tokens, https://platform.claude.com/docs/en/about-claude/pricing
const PRICES = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-sonnet-5-6': { input: 2, output: 10 },
};
const AT_ONCE = 14;
const TIMEOUT_MS = 120_000;
const LONG = [15, 30].map(longEnquiry);

const readTimed = async (client, { model, enquiry, round }) => {
  const startedAt = performance.now();
  const job = { model, id: enquiry.id, round };
  try {
    const { raw, usage } = await readMessage(client, { model, message: enquiry.text });
    return { ...job, ms: Math.round(performance.now() - startedAt), raw, input: usage.input_tokens, output: usage.output_tokens };
  } catch (error) {
    if (!(error instanceof ReadingError)) throw error;
    return { ...job, ms: Math.round(performance.now() - startedAt), failure: `${error.code} ${error.cause?.message ?? ''}`.trim() };
  }
};

const readAll = async (rounds) => {
  const client = new Anthropic({ maxRetries: 0, timeout: TIMEOUT_MS });
  const jobs = Object.keys(PRICES).flatMap((model) => [
    ...Array.from({ length: rounds }, (_, round) => ENQUIRIES.map((enquiry) => ({ model, enquiry, round }))).flat(),
    ...LONG.map((enquiry) => ({ model, enquiry, round: 0 })),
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

const report = (model, readings) => {
  const enquiries = [...ENQUIRIES, ...LONG];
  const graded = readings
    .filter(({ raw }) => raw)
    .map((reading) => ({ ...reading, ...gradeReading(enquiries.find(({ id }) => id === reading.id), reading.raw) }));
  const usual = graded.filter(({ id }) => !id.startsWith('dluga'));
  const times = usual.map(({ ms }) => ms);
  const seconds = (part) => (percentile(times, part) / 1000).toFixed(1);
  console.log(`\n${model}: ${usual.length} readings, ${sumOf(usual.map(({ values }) => values))} values`);
  console.log(`  wrong without a mark: ${sumOf(usual.map(({ silent }) => silent.length))}, in ${usual.filter(({ silent }) => silent.length).length} readings`);
  const conflicts = usual.filter(({ id }) => enquiries.some((enquiry) => enquiry.id === id && enquiry.conflict && !enquiry.isArguable));
  console.log(`  two values in the message, not told: ${sumOf(conflicts.map(({ untold }) => untold.length))} of ${conflicts.length}`);
  console.log(`  wrong with a mark: ${sumOf(usual.map(({ marked }) => marked.length))}, needless marks: ${sumOf(usual.map(({ needless }) => needless.length))}`);
  console.log(`  time: median ${seconds(0.5)} s, 95% within ${seconds(0.95)} s, longest ${seconds(1)} s`);
  console.log(`  cost of one reading: ${(sumOf(usual.map(costOf)) / usual.length).toFixed(5)} USD, all calls ${sumOf(readings.map(costOf)).toFixed(3)} USD`);
  for (const { id, round, silent, untold, marked, needless } of graded.filter((grade) => [grade.silent, grade.untold, grade.marked, grade.needless].some(({ length }) => length))) {
    console.log(`    ${id} #${round + 1}: silent [${silent.join('; ')}] untold [${untold.join('; ')}] marked [${marked.join('; ')}] needless [${needless.join('; ')}]`);
  }
  for (const { id, ms, input, output } of graded.filter((grade) => grade.id.startsWith('dluga'))) console.log(`    ${id}: ${ms} ms, ${input} + ${output} tokens`);
  for (const { id, ms, failure } of readings.filter((reading) => reading.failure)) console.log(`    ${id}: ${ms} ms, NOT READ, ${failure}`);
};

const [first, second] = process.argv.slice(2);
if (!first) throw new Error('Give the file for the results');
const isGradingOnly = first === '--grade';
if (!isGradingOnly) writeFileSync(first, JSON.stringify(await readAll(Number(second ?? 1)), null, 1));
const readings = JSON.parse(readFileSync(isGradingOnly ? second : first, 'utf8'));
for (const model of Object.keys(PRICES)) report(model, readings.filter((reading) => reading.model === model));
