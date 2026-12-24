// Makes the PDF files of the demo: the one behind the sample enquiry, with pictures of its pages, and the ones the
// reading of documents is measured on. Usage: node scripts/make-documents.js [sample|eval]
// Every run writes other bytes (a PDF carries its date), and the stored reading of the sample is tied to them:
// after "sample" run scripts/read-samples.js.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { DOCUMENT_ENQUIRIES, documentHtml } from '../eval/documents.js';

const SAMPLE = 'oslony-stodoly';
const A4 = { width: 794, height: 1123 };
const PAGE_PICTURE_SCALE = 1.5;
const SCAN_SCALE = 1.3;

const root = new URL('../', import.meta.url);
const inRepo = (path) => new URL(path, root).pathname;

const printed = (page) => page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });

const makeSample = async (browser) => {
  const page = await browser.newPage({ viewport: A4, deviceScaleFactor: PAGE_PICTURE_SCALE });
  await page.goto(new URL(`documents/${SAMPLE}.html`, root).href);
  writeFileSync(inRepo(`public/dokumenty/${SAMPLE}.pdf`), await printed(page));
  for (const [index, sheet] of (await page.locator('.page').all()).entries()) {
    await sheet.screenshot({ path: inRepo(`public/dokumenty/${SAMPLE}-${index + 1}.png`) });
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
  mkdirSync(inRepo('eval/pdf'), { recursive: true });
  for (const { id, pages, isScan } of DOCUMENT_ENQUIRIES) {
    const page = await browser.newPage({ viewport: A4, deviceScaleFactor: SCAN_SCALE });
    await page.setContent(documentHtml(pages));
    writeFileSync(inRepo(`eval/pdf/${id}.pdf`), isScan ? await scanned(browser, page) : await printed(page));
    await page.close();
  }
};

const wanted = process.argv[2];
const browser = await chromium.launch();
try {
  if (wanted !== 'eval') await makeSample(browser);
  if (wanted !== 'sample') await makeMeasured(browser);
} finally {
  await browser.close();
}
