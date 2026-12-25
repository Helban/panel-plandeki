import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const PAGE_END = '\f';

/** The text of a PDF file, page by page, with plain spaces. Needs pdftotext from poppler-utils. */
export const pagesOf = async (file) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'quote-'));
  try {
    const address = path.join(directory, 'quote.pdf');
    await writeFile(address, file);
    const { stdout } = await run('pdftotext', ['-layout', address, '-']);
    return stdout.split(PAGE_END).slice(0, -1).map((page) => page.replace(/\s+/g, ' ').trim());
  } finally {
    await rm(directory, { recursive: true });
  }
};
