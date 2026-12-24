import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startStandIns } from './stand-ins.js';
import { newVisitor, startServer } from './visitor.js';

const MESSAGE = '12 sztuk 4 x 3 m, szare, z montażem';

let standIns;
before(async () => { standIns = await startStandIns(); });
after(() => standIns.close());

const withLimits = async (limits, check) => {
  const server = await startServer({ limits, services: standIns.services });
  standIns.calls.anthropic.length = 0;
  try {
    await check(server);
  } finally {
    await server.close();
  }
};

const from = (address) => ({ headers: { 'CF-Connecting-IP': address } });
const problemOf = ({ answer }) => answer.enquiries[0].readingProblem;

const readTimes = async (visitor, times, options) => {
  const problems = [];
  for (let time = 0; time < times; time++) problems.push(problemOf(await visitor.submit({ message: `${MESSAGE} ${time}` }, options)));
  return problems;
};

test('one copy gets its number of readings, then an empty form', async () => {
  await withLimits({ readingsPerCopy: 2 }, async (server) => {
    assert.deepEqual(await readTimes(newVisitor(server), 3), [null, null, 'copyUsedUp']);
    assert.equal(standIns.calls.anthropic.length, 2);
  });
});

test('starting over does not give an address its readings back', async () => {
  await withLimits({ readingsPerAddress: 2 }, async (server) => {
    const visitor = newVisitor(server);
    await readTimes(visitor, 2, from('203.0.113.1'));
    await visitor.send('POST', '/api/start-over');
    assert.deepEqual(await readTimes(visitor, 1, from('203.0.113.1')), ['unavailable']);
    assert.deepEqual(await readTimes(newVisitor(server), 1, from('203.0.113.2')), [null]);
  });
});

test('addresses of one IPv6 network count as one', async () => {
  await withLimits({ readingsPerAddress: 1 }, async (server) => {
    assert.deepEqual(await readTimes(newVisitor(server), 1, from('2001:db8:1:2::1')), [null]);
    assert.deepEqual(await readTimes(newVisitor(server), 1, from('2001:db8:1:2:ffff::9')), ['unavailable']);
    assert.deepEqual(await readTimes(newVisitor(server), 1, from('2001:db8:1:3::1')), [null]);
  });
});

test('everybody together has a daily limit, and a limit of zero turns live reading off', async () => {
  await withLimits({ readingsPerDay: 1 }, async (server) => {
    assert.deepEqual(await readTimes(newVisitor(server), 1, from('203.0.113.1')), [null]);
    assert.deepEqual(await readTimes(newVisitor(server), 1, from('203.0.113.2')), ['unavailable']);
  });
  await withLimits({ readingsPerDay: 0 }, async (server) => {
    const visitor = newVisitor(server);
    assert.deepEqual(await readTimes(visitor, 1), ['unavailable']);
    assert.equal(standIns.calls.anthropic.length, 0);
    assert.equal((await visitor.read('wiata')).status, 200);
  });
});

test('a day without readings does not use up the readings of the copy', async () => {
  await withLimits({ readingsPerDay: 0, readingsPerCopy: 1 }, async (server) => {
    assert.deepEqual(await readTimes(newVisitor(server), 3), Array(3).fill('unavailable'));
  });
});

test('parallel requests do not slip past a limit', async () => {
  await withLimits({ readingsPerCopy: 2 }, async (server) => {
    const visitor = newVisitor(server);
    await visitor.read('wiata');
    const answers = await Promise.all(Array.from({ length: 4 }, (_, index) => visitor.submit({ message: `${MESSAGE} ${index}` })));
    assert.ok(answers.every(({ status }) => status === 200));
    assert.equal(standIns.calls.anthropic.length, 2);
  });
});

test('everybody together can make only so many copies a day', async () => {
  await withLimits({ copiesPerDay: 1 }, async (server) => {
    assert.equal((await newVisitor(server).read('wiata')).status, 200);
    assert.equal((await newVisitor(server).read('wiata')).status, 429);
  });
});

test('quick repeated readings are held back even below the daily limits', async () => {
  await withLimits({ readingsPerCopy: 100, readingsPerAddress: 100 }, async (server) => {
    // New copies all the time, so only the address can hold them back.
    const problems = [];
    for (let visit = 0; visit < 7; visit++) problems.push(...await readTimes(newVisitor(server), 1, from('203.0.113.9')));
    assert.deepEqual(problems.slice(0, 5), Array(5).fill(null));
    assert.equal(problems[6], 'unavailable');
  });
});

test('one address can make only so many copies a day, and can still look around', async () => {
  await withLimits({ copiesPerAddress: 2 }, async (server) => {
    const statuses = [];
    for (let copy = 0; copy < 3; copy++) statuses.push((await newVisitor(server).read('wiata', from('203.0.113.1'))).status);
    assert.deepEqual(statuses, [200, 200, 429]);
    assert.deepEqual((await newVisitor(server).read('wiata', from('203.0.113.1'))).answer, { error: 'tooManyCopiesToday' });
    assert.equal((await newVisitor(server).open()).status, 200);
    assert.equal((await newVisitor(server).read('wiata', from('203.0.113.2'))).status, 200);
  });
});

const dailyUseOf = async (server) => {
  const worker = server.getWorker('panel-plandeki');
  const [id] = await worker.listDurableObjectIds('DailyUse');
  return worker.getDurableObjectStorage('DailyUse', { id });
};

test('the day keeps no address, and yesterday does not count today', async () => {
  await withLimits({ readingsPerAddress: 1 }, async (server) => {
    const visitor = newVisitor(server);
    await readTimes(visitor, 1, from('203.0.113.77'));
    const storage = await dailyUseOf(server);
    const uses = await storage.exec('SELECT * FROM uses');
    assert.equal(uses.length, 4);
    assert.ok(!JSON.stringify(uses).includes('203.0'));

    await storage.exec('UPDATE day SET number = number - 1');
    assert.deepEqual(await readTimes(visitor, 1, from('203.0.113.77')), [null]);
    assert.ok((await storage.exec('SELECT user FROM uses')).every(({ user }) => !uses.some((old) => old.user === user && user !== 'everybody')));
  });
});
