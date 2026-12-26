// Makes the PDF files of the demo: the one behind the sample enquiry, with pictures of its pages, and the ones the
// reading of documents is measured on. Usage: node scripts/make-documents.js <language> [sample|eval]
// Every run writes other bytes (a PDF carries its date), and the stored reading of the sample is tied to them:
// after "sample" run scripts/read-samples.js.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { documentHtml } from '../eval/pages.js';
import { editionIn, LANGUAGES } from '../src/editions/index.js';

const A4 = { width: 794, height: 1123 };
const PAGE_PICTURE_SCALE = 1.5;
const SCAN_SCALE = 1.3;

const [language, wanted] = process.argv.slice(2);
if (!LANGUAGES.includes(language)) throw new Error(`Give the language, one of ${LANGUAGES.join(', ')}`);
const { DOCUMENT_ENQUIRIES } = await import(`../eval/${language}/documents.js`);
const [[sampleId, sample]] = Object.entries(editionIn(language).samples.documents);

const root = new URL('../', import.meta.url);
const inRepo = (path) => new URL(path, root).pathname;

const printed = (page) => page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });

const makeSample = async (browser) => {
  const page = await browser.newPage({ viewport: A4, deviceScaleFactor: PAGE_PICTURE_SCALE });
  await page.goto(new URL(`documents/${sampleId}.html`, root).href);
  writeFileSync(inRepo(`public${sample.file}`), await printed(page));
  for (const [index, sheet] of (await page.locator('.page').all()).entries()) {
    await sheet.screenshot({ path: inRepo(`public${sample.pages[index]}`) });
  }
  await page.close();
};

/** Pages without any text in them, a little crooked and grey, as they come out of an office scanner. */
const scanned = async (browser, page) => {
  const pictures = [];
  for (const sheet of await page.locator('.page').all()) pictures.push((await sheet.screenshot({ type: 'jpeg', quality: 55 })).toString('base64'));
  const scan = await browser.newPage();
  await scan.setContent(`<style>@page { size: A4; margin: 0; } body { margin: 0; }
    div { height: 297mm; overflow: hidden; break-after: page; } img { width: 100%; rotate: 1.2deg; filter: grayscale(1) contrast(0.8); }</style>
    ${pictures.map((picture) => `<div><img src="data:image/jpeg;base64,${picture}"></div>`).join('')}`);
  const pdf = await printed(scan);
  await scan.close();
  return pdf;
};

const makeMeasured = async (browser) => {
  mkdirSync(inRepo(`eval/${language}/pdf`), { recursive: true });
  for (const { id, pages, isScan } of DOCUMENT_ENQUIRIES) {
    const page = await browser.newPage({ viewport: A4, deviceScaleFactor: SCAN_SCALE });
    await page.setContent(documentHtml(pages, language));
    writeFileSync(inRepo(`eval/${language}/pdf/${id}.pdf`), isScan ? await scanned(browser, page) : await printed(page));
    await page.close();
  }
};

const browser = await chromium.launch();
try {
  if (wanted !== 'eval') await makeSample(browser);
  if (wanted !== 'sample') await makeMeasured(browser);
} finally {
  await browser.close();
}
