import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { pagesOf } from '../../scripts/pdf-text.js';
import { modelReply, readingOf, startStandIns, tarpaulin } from './stand-ins.js';
import { newVisitor, nextAddress, openLink, startServer } from './visitor.js';

const EVERY_POLISH_LETTER = 'zażółć gęślą jaźń ZAŻÓŁĆ GĘŚLĄ JAŹŃ';
const NOTE = 'Dokument przykładowy, firma zmyślona.';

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

/** Lets the stand-in for the model read `items` for a customer called `company`, and sends a quote for them. */
const sentQuote = async (on, { company = 'Zakład próbny', items = [tarpaulin] } = {}) => {
  standIns.replies.anthropic = () => modelReply(readingOf(items, { customer: { company, person: '', email: 'tajny@example.com', phone: '', taxId: '' } }));
  const visitor = newVisitor(on);
  const { answer: { enquiries: [{ id }] } } = await visitor.submit({ message: 'Zapytanie próbne' });
  const { number } = (await visitor.prepare(id)).answer.quotes.at(-1);
  await visitor.as('owner');
  await visitor.approve(number);
  const { answer } = await visitor.sendQuote(number);
  return { visitor, number, link: { copyId: answer.copy, secret: answer.quotes.at(-1).linkSecret } };
};

const from = (address) => ({ 'CF-Connecting-IP': address });

const withServer = async (options, check) => {
  const other = await startServer({ services: standIns.services, ...options });
  try {
    await check(other);
  } finally {
    await other.close();
  }
};

test('the file has every Polish letter in our own font, and the amounts of the page', async () => {
  const { number, link } = await sentQuote(server, { company: EVERY_POLISH_LETTER });
  const customer = openLink(server, link);
  const { status, answer, headers } = await customer.file();
  assert.equal(status, 200);
  assert.deepEqual([headers.get('Cache-Control'), headers.get('X-Robots-Tag')], ['no-store', 'noindex']);

  const [page, ...others] = await pagesOf(answer);
  assert.deepEqual(others, []);
  assert.ok(page.includes(EVERY_POLISH_LETTER), page);
  const { quote: { total } } = (await customer.open()).answer;
  assert.deepEqual(total, { net: 792000, vat: 182160, gross: 974160 });
  for (const words of [`Oferta nr ${number}`, '7 920,00 zł', '1 821,60 zł', '9 741,60 zł', '12 szt.', NOTE]) assert.ok(page.includes(words), words);
  assert.match(page, /4 ?× ?3/);

  const fonts = [...answer.toString('latin1').matchAll(/\/FontName \/([\w+-]+)/g)].map((match) => match[1]);
  assert.ok(fonts.length > 0);
  for (const font of fonts) assert.match(font, /Atkinson/);
});

test('every page of a long quote says that the company is invented', async () => {
  const { link } = await sentQuote(server, { items: Array(15).fill(tarpaulin) });
  const pages = await pagesOf((await openLink(server, link).file()).answer);
  assert.ok(pages.length >= 3, String(pages.length));
  for (const page of pages) {
    assert.ok(page.includes(NOTE), page);
    assert.ok(page.includes('Plandeki Wichura'), page);
  }
  assert.ok(pages.at(-1).includes('Brutto'));
});

test('a name that looks like a page stays a name', async () => {
  const company = '</script><h1>$& ZMIANA</h1><!--';
  const { link } = await sentQuote(server, { company });
  const [page] = await pagesOf((await openLink(server, link).file()).answer);
  assert.ok(page.includes(company), page);
});

test('the file shows one quote and nothing else of the panel', async () => {
  const { visitor, link } = await sentQuote(server);
  const other = await visitor.read('wiata');
  const names = other.answer.customers.map(({ name }) => name).filter((name) => name && name !== 'Zakład próbny');
  assert.ok(names.length >= 4);
  const { answer } = await openLink(server, link).file();
  const text = (await pagesOf(answer)).join('\n');
  for (const secret of [...names, 'tajny@example.com', 'Zapytanie próbne', link.copyId, link.secret]) {
    assert.ok(!text.includes(secret), secret);
    assert.ok(!answer.includes(secret), secret);
  }
});

test('without the secret of a sent quote there is no file, and nobody pays for asking', async () => {
  await withServer({ limits: { filesPerDay: 1 } }, async (on) => {
    const { visitor, number, link } = await sentQuote(on);
    const refused = { status: 410, answer: { error: 'deadLink' } };
    const ask = async (credentials) => {
      const { status, answer } = await openLink(on, credentials).file();
      return { status, answer };
    };
    assert.deepEqual(await ask({ ...link, secret: '0'.repeat(64) }), refused);
    assert.deepEqual(await ask({ ...link, copyId: '0'.repeat(64) }), refused);
    assert.deepEqual(await ask({ ...link, secret: '' }), refused);
    assert.deepEqual(await ask({ ...link, secret: visitor.cookie.split('.')[1] }), refused, 'the secret of the session is not the one of a quote');
    assert.equal((await openLink(on, link).file()).status, 200, 'the only place of the day is still there');

    await visitor.withdraw(number);
    assert.deepEqual(await ask(link), refused);
  });
});

test('another site cannot use up the files of a customer', async () => {
  const { link } = await sentQuote(server);
  assert.equal((await openLink(server, link).file({ Origin: 'https://example.com' })).status, 403);
});

const NO_BROWSER = { timeouts: { file: 1 } };
const LIMIT_REACHED = [429, 'tooManyFiles'];

const outcomeOf = async (on, link, headers) => {
  const { status, answer } = await openLink(on, link).file(headers);
  return [status, answer.error];
};

test('a browser that does not answer gives a reason, and the page of the quote works on', async () => {
  await withServer(NO_BROWSER, async (on) => {
    const { link } = await sentQuote(on);
    assert.deepEqual(await outcomeOf(on, link), [503, 'fileUnavailable']);
    assert.equal((await openLink(on, link).open()).status, 200);
  });
});

test('a copy, an address and the day have their limits, counted before the browser starts', async () => {
  // Without a browser, so an answer about a limit can only come from before it.
  await withServer({ ...NO_BROWSER, limits: { filesPerCopy: 2, filesPerAddress: 3, filesPerDay: 5 } }, async (on) => {
    const [first, second, third, fourth] = await Promise.all(Array.from({ length: 4 }, () => sentQuote(on)));
    const statuses = async (link, times, address) => {
      const seen = [];
      for (let time = 0; time < times; time++) seen.push((await outcomeOf(on, link, from(address)))[0]);
      return seen;
    };
    assert.deepEqual(await statuses(first.link, 3, '203.0.113.1'), [503, 503, 429], 'the copy');
    assert.deepEqual(await statuses(first.link, 1, '203.0.113.2'), [429], 'the copy, from another address');
    assert.deepEqual(await statuses(second.link, 2, '203.0.113.1'), [503, 429], 'the address');
    assert.deepEqual(await statuses(third.link, 2, '203.0.113.3'), [503, 503]);
    assert.deepEqual(await outcomeOf(on, fourth.link, from('203.0.113.4')), LIMIT_REACHED, 'the day');
  });
});

test('starting over gives neither the address nor the day its files back', async () => {
  await withServer({ ...NO_BROWSER, limits: { filesPerAddress: 1 } }, async (on) => {
    const address = from(nextAddress());
    const { visitor, link } = await sentQuote(on);
    assert.deepEqual(await outcomeOf(on, link, address), [503, 'fileUnavailable']);
    await visitor.send('POST', '/api/start-over');
    const { link: next } = await sentQuote(on);
    assert.deepEqual(await outcomeOf(on, next, address), LIMIT_REACHED);
  });
});
