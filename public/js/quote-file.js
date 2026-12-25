import { fetchQuoteFile } from './customer-api.js';
import { element } from './dom.js';
import { PanelError } from './request.js';
import texts from './texts/pl.js';

const words = texts.quoteFile;

// Any other failure means for the person that there is no file for now.
const TOLD_APART = ['tooManyFiles', 'deadLink'];

// What has become of every file asked for since the page was loaded: a redraw must not forget it, and a second press must
// not use up another place in the daily limit.
const files = new Map();
// The controls on the page now. A redraw brings new ones while a file is still being made.
let shown = null;

const save = ({ address, name }) => element('a', { href: address, download: name }).click();

const newsOf = ({ isPreparing, name, address, problem }, otherWay) => {
  if (isPreparing) return [words.preparing];
  if (address) return [`${words.ready} `, element('a', { href: address, download: name }, name)];
  if (problem) return [words.problems[problem] ? `${words.problems[problem]} ${otherWay}` : texts.customerErrors[problem]];
  return [];
};

const drawNews = () => {
  const { key, button, news, otherWay } = shown;
  const file = files.get(key) ?? {};
  button.setAttribute('aria-disabled', String(file.isPreparing === true));
  news.classList.toggle('is-problem', file.problem !== undefined);
  news.replaceChildren(...newsOf(file, otherWay));
};

const remember = (key, file) => {
  files.set(key, file);
  drawNews();
};

const prepare = async (key, { link, name }) => {
  remember(key, { isPreparing: true });
  // On a phone the button can be the last thing above the bar with the total.
  shown.news.scrollIntoView({ block: 'nearest' });
  try {
    const address = URL.createObjectURL(await fetchQuoteFile(link));
    remember(key, { address, name });
    save({ address, name });
  } catch (error) {
    remember(key, { problem: TOLD_APART.includes(error.code) ? error.code : 'fileUnavailable' });
    if (!(error instanceof PanelError)) throw error;
  }
};

/**
 * The button that brings the quote as a PDF file, and the place for what has become of it. `otherWay` says where to
 * print the quote when there is no file.
 */
export const quoteFile = ({ number, status }, { link, otherWay }) => {
  // The customer's answer is written on the file, so the one from before it is another file.
  const key = `${link} ${status}`;
  const name = words.fileName(number);
  const button = element('button', { type: 'button', id: 'download-quote' }, words.download);
  const news = element('p', { id: 'quote-file-news', className: 'file-news' });
  news.setAttribute('role', 'status');
  button.addEventListener('click', () => {
    const file = files.get(key) ?? {};
    if (file.address) save(file);
    else if (!file.isPreparing) prepare(key, { link, name });
  });
  shown = { key, button, news, otherWay };
  drawNews();
  return { button, news };
};
