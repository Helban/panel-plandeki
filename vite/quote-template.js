import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const MODULE = 'virtual:quote-template';
const RESOLVED = `\0${MODULE}`;
const PUBLIC = new URL('../public/', import.meta.url);
const PAGE_SCRIPT = fileURLToPath(new URL('../src/quote-file/page.js', import.meta.url));

const read = (address) => readFileSync(new URL(address.replace(/^\//, ''), PUBLIC));

// Anything the page would still have to load. Its policy forbids that, so the file would silently go without it.
const LEFT_OUTSIDE = /<link\b|\ssrc(?:set)?=|url\((?!["']?data:)|@import/;

/** The page behind a customer's link, by its language. */
const QUOTE_PAGES = { pl: 'oferta.html', en: 'en/quote.html' };

/** Says which piece of the customer's page has moved, instead of making a file without it. */
const replaceIn = (text, pattern, replacement) => {
  const replaced = text.replace(pattern, replacement);
  if (replaced === text) throw new Error(`the page of a quote or its styles no longer have ${pattern}`);
  return replaced;
};

const withFontsInside = (css) =>
  css.replace(/url\("(\/fonts\/[^"]+\.woff2)"\)/g, (_, font) => `url("data:font/woff2;base64,${read(font).toString('base64')}")`);

const bundledScript = async () => {
  const [{ output }] = await build({
    configFile: false,
    logLevel: 'warn',
    publicDir: false,
    build: { write: false, lib: { entry: PAGE_SCRIPT, formats: ['es'], fileName: 'page' } },
  });
  // The end of a script element inside a string would end the script itself.
  return output[0].code.replaceAll('</script', '<\\/script');
};

const policy = (script) => {
  const digest = createHash('sha256').update(script).digest('base64');
  return `default-src 'none'; script-src 'sha256-${digest}'; style-src 'unsafe-inline'; font-src data:`;
};

/** The customer's page as one piece: styles, fonts and script inside, nothing to load. Cut in two where the quote goes. */
const quoteTemplate = (file, script) => {
  const html = [
    [/<link rel="stylesheet" href="(.+?)">/g, (_, sheet) => `<style>${withFontsInside(read(sheet).toString())}</style>`],
    [/\s*<link rel="(?:icon|preload|modulepreload)".*?>/g, ''],
    [/\s*<script type="module" src=.*?<\/script>/, ''],
    ['<head>', () => `<head>\n  <meta http-equiv="Content-Security-Policy" content="${policy(script)}">`],
    ['</body>', () => `<script type="application/json" id="quote">QUOTE</script>\n<script type="module">${script}</script>\n</body>`],
  ].reduce((page, [pattern, replacement]) => replaceIn(page, pattern, replacement), read(file).toString());
  const [outside] = html.replace(script, '').match(LEFT_OUTSIDE) ?? [];
  if (outside) throw new Error(`the page of the file would still load something: ${outside}`);
  const [before, after, ...others] = html.split('QUOTE</script>');
  if (others.length > 0) throw new Error('the place for the quote is not unique');
  return { before, after: `</script>${after}` };
};

/**
 * Gives the Worker the pages the PDF files are printed from, one for a language. They are made while building, out of the files the customer's
 * browser gets, so the file, the print and the page share one template.
 */
export const quoteTemplatePlugin = () => ({
  name: 'quote-template',
  resolveId: (id) => (id === MODULE ? RESOLVED : null),
  load: async (id) => {
    if (id !== RESOLVED) return null;
    const script = await bundledScript();
    const templates = Object.fromEntries(Object.entries(QUOTE_PAGES).map(([language, file]) => [language, quoteTemplate(file, script)]));
    return `export const templates = ${JSON.stringify(templates)};`;
  },
});
