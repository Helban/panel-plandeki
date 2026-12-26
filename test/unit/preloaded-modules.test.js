import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const SCRIPTS = new URL('../../public/js/', import.meta.url);

/** Every module the browser needs for `entry`, following the imports. */
const modulesOf = (entry) => {
  const found = new Set();
  const follow = (address) => {
    if (found.has(address.href)) return;
    found.add(address.href);
    for (const [, imported] of readFileSync(address, 'utf8').matchAll(/^import .*from '(.+)';$/gm)) follow(new URL(imported, address));
  };
  follow(new URL(entry, SCRIPTS));
  return [...found].map((href) => href.replace(SCRIPTS.href, '/js/')).toSorted();
};

for (const [page, entry] of [['index', 'app.js'], ['oferta', 'customer-app.js'], ['en/index', 'app.js'], ['en/quote', 'customer-app.js']]) {
  test(`${page}.html names every module up front, or a phone would ask for them layer by layer`, () => {
    const html = readFileSync(new URL(`../${page}.html`, SCRIPTS), 'utf8');
    const preloaded = [...html.matchAll(/<link rel="modulepreload" href="(.+?)">/g)].map((match) => match[1]);
    assert.ok(preloaded.length > 10);
    assert.deepEqual([...preloaded, `/js/${entry}`].toSorted(), modulesOf(entry));
  });
}

/** What a page is made of, without its words: the names, classes and roles that the scripts and styles hold on to. */
const skeletonOf = (page) => readFileSync(new URL(`../${page}.html`, SCRIPTS), 'utf8')
  .match(/<[a-z][^>]*>/g)
  .filter((tag) => !tag.startsWith('<meta'))
  .map((tag) => tag.replace(/ (?:aria-label|href|hreflang|lang|content)="[^"]*"/g, ''));

test('a page is the same in every language but for its words and addresses', () => {
  for (const [polish, english] of [['index', 'en/index'], ['oferta', 'en/quote']]) {
    assert.ok(skeletonOf(polish).length > 30);
    assert.deepEqual(skeletonOf(english), skeletonOf(polish), english);
  }
});

test('the start pages name each other, and the English one is for everybody who speaks neither', () => {
  for (const [page, own] of [['index', '/'], ['en/index', '/en/']]) {
    const html = readFileSync(new URL(`../${page}.html`, SCRIPTS), 'utf8');
    const alternates = [...html.matchAll(/<link rel="alternate" hreflang="(.+?)" href="https:\/\/panel\.helban\.dev(.+?)">/g)].map(([, language, path]) => [language, path]);
    assert.deepEqual(alternates, [['pl', '/'], ['en', '/en/'], ['x-default', '/en/']], page);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://panel\\.helban\\.dev${own}">`));
  }
});

test('nothing in the source of the English pages is in Polish, but for the way to the Polish one', () => {
  for (const page of ['en/index', 'en/quote']) {
    const html = readFileSync(new URL(`../${page}.html`, SCRIPTS), 'utf8').replace(/<a id="other-language".*?<\/a>/, '');
    assert.doesNotMatch(html, /[ąćęłńóśźż]|plandek|zapytani|zleceni|ofert/i, page);
  }
});
