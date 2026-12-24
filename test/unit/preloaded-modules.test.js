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

for (const [page, entry] of [['index', 'app.js'], ['oferta', 'customer-app.js']]) {
  test(`${page}.html names every module up front, or a phone would ask for them layer by layer`, () => {
    const html = readFileSync(new URL(`../${page}.html`, SCRIPTS), 'utf8');
    const preloaded = [...html.matchAll(/<link rel="modulepreload" href="(.+?)">/g)].map((match) => match[1]);
    assert.ok(preloaded.length > 10);
    assert.deepEqual([...preloaded, `/js/${entry}`].toSorted(), modulesOf(entry));
  });
}
