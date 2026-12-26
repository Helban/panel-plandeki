import { actionButton, actionLink } from './action.js';
import { addressOf, inPanel } from './address.js';
import { acceptQuote, fetchCustomerQuote, ownLink, rejectQuote } from './customer-api.js';
import { element, showLoaded } from './dom.js';
import { keepFocus } from './keep-focus.js';
import { language, pagesIn } from './language.js';
import { onReturn } from './on-return.js';
import { pointerReleased } from './pointer.js';
import { quoteFile } from './quote-file.js';
import { quoteSheet } from './quote-sheet.js';
import { PanelError } from './request.js';
import texts from './texts.js';

const demoBar = document.getElementById('demo-bar');
const noticeArea = document.getElementById('notice');
const pageArea = document.getElementById('page');

let visit = null;
let isLinkAlive = false;

const printButton = () => {
  const button = element('button', { type: 'button', id: 'print-quote' }, texts.print);
  button.addEventListener('click', () => window.print());
  return button;
};

const answerButtons = () => [
  actionButton({ id: 'accept-quote', label: texts.acceptQuote, isPrimary: true }, () => update(acceptQuote())),
  actionButton({ id: 'reject-quote', label: texts.rejectQuote }, () => update(rejectQuote())),
];

/** Only for the owner of the copy, right under the confirmation: this is where the way back to the panel is looked for. */
const orderLink = ({ quote, isOwner }) =>
  (isOwner && quote.status === 'accepted' ? [actionLink({ href: inPanel(addressOf.order(quote.number)), label: texts.showOrder, isPrimary: true })] : []);

const quotePage = ({ quote, isOwner }) => {
  const actions = quote.status === 'sent' ? answerButtons() : orderLink({ quote, isOwner });
  const file = quoteFile(quote, { link: ownLink(), otherWay: texts.quoteFile.printHere });
  return [
    ...quoteSheet(quote),
    element('div', { className: 'answer' }, ...actions, element('div', { className: 'on-paper' }, file.button, printButton())),
    file.news,
  ];
};

/** Shown only to the owner of the copy: a customer with the link must not learn about the panel. */
const demoBarContent = ({ number, status }) => [
  element('p', {}, texts.demoBar[status]),
  status === 'accepted'
    ? element('a', { id: 'show-order', className: 'button', href: inPanel(addressOf.order(number)) }, texts.showOrder)
    : element('a', { href: inPanel(addressOf.quote(number)) }, texts.demoBar.back),
];

const draw = () => {
  document.title = visit ? texts.customerPageTitle(visit.quote.number) : document.title;
  // The owner keeps the way back even when the link has just died.
  demoBar.replaceChildren(...(visit?.isOwner ? demoBarContent(visit.quote) : []));
  pageArea.replaceChildren(...(visit && isLinkAlive ? quotePage(visit) : []));
};

/** A quote is shown in the language it was made in, also when somebody has put its link behind the address of the other page. */
const isElsewhere = (loaded) => {
  if (loaded.language === language) return false;
  location.replace(`${pagesIn(loaded.language).quote}${location.hash}`);
  return true;
};

const update = async (pendingVisit) => {
  const statusBefore = visit?.quote.status;
  let notice = [];
  try {
    const loaded = await pendingVisit;
    if (isElsewhere(loaded)) return;
    visit = loaded;
    isLinkAlive = true;
  } catch (error) {
    if (!(error instanceof PanelError)) throw error;
    isLinkAlive = error.code !== 'deadLink';
    notice = [element('p', {}, texts.customerErrors[error.code] ?? texts.customerErrors.unavailable)];
  }
  await pointerReleased();
  // After a failure too: the buttons work once, and the redraw brings back fresh ones.
  keepFocus(draw, 'answer-given');
  noticeArea.replaceChildren(...notice);
  showLoaded();
  const news = notice[0] ?? (visit.quote.status !== statusBefore && document.getElementById('answer-given'));
  if (statusBefore && news) news.scrollIntoView({ block: 'nearest' });
};

// Another link pasted into the same tab changes only the part after the #, and the page is not loaded again.
window.addEventListener('hashchange', () => update(fetchCustomerQuote()));

onReturn(() => {
  if (visit?.quote.status === 'sent') update(fetchCustomerQuote());
});

update(fetchCustomerQuote());
