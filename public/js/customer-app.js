import { actionButton } from './action.js';
import { acceptQuote, fetchCustomerQuote, rejectQuote } from './customer-api.js';
import { element } from './dom.js';
import { formatDay } from './format.js';
import { keepFocus } from './keep-focus.js';
import { lockedLines } from './locked-line.js';
import { pointerReleased } from './pointer.js';
import { PanelError } from './request.js';
import { sums } from './sums.js';
import texts from './texts/pl.js';

const demoBar = document.getElementById('demo-bar');
const noticeArea = document.getElementById('notice');
const pageArea = document.getElementById('page');

let visit = null;

const printButton = () => {
  const button = element('button', { type: 'button', id: 'print-quote' }, texts.print);
  button.addEventListener('click', () => window.print());
  return button;
};

const answerButtons = () => [
  actionButton({ id: 'accept-quote', label: texts.acceptQuote, isPrimary: true }, () => update(acceptQuote())),
  actionButton({ id: 'reject-quote', label: texts.rejectQuote }, () => update(rejectQuote())),
];

const answerGiven = ({ status, answeredAt }) =>
  element('p', { id: 'answer-given', className: 'answer-given', tabIndex: -1 }, texts.answerGiven[status](formatDay(answeredAt)));

const quotePage = (quote) => {
  const isOpen = quote.status === 'sent';
  return [
    element('h1', {}, texts.quoteTitle(quote.number)),
    element('p', { className: 'soft' }, formatDay(quote.sentAt)),
    ...(isOpen ? [] : [answerGiven(quote)]),
    element('address', {}, element('strong', {}, quote.customer.name), quote.customer.person, element('br'), quote.customer.address),
    lockedLines(quote.lines),
    sums(quote.total),
    element('div', { className: 'answer' }, ...(isOpen ? answerButtons() : []), printButton()),
  ];
};

/** Shown only to the owner of the copy: a customer with the link must not learn about the panel. */
const demoBarContent = ({ number, status }) => [
  element('p', {}, status === 'accepted' ? texts.demoBar.accepted : texts.demoBar.viewing),
  element('a', { href: `/#oferta/${number}` }, texts.demoBar.back),
];

const draw = () => {
  document.title = visit ? texts.customerPageTitle(visit.quote.number) : document.title;
  demoBar.replaceChildren(...(visit?.isOwner ? demoBarContent(visit.quote) : []));
  pageArea.replaceChildren(...(visit ? quotePage(visit.quote) : []));
};

const update = async (pendingVisit) => {
  let notice = [];
  try {
    visit = await pendingVisit;
  } catch (error) {
    if (!(error instanceof PanelError)) throw error;
    if (error.code === 'deadLink') visit = null;
    notice = [element('p', {}, texts.errors[error.code] ?? texts.errors.unavailable)];
  }
  await pointerReleased();
  // After a failure too: the buttons work once, and the redraw brings back fresh ones.
  keepFocus(draw, 'answer-given');
  noticeArea.replaceChildren(...notice);
};

// Another link pasted into the same tab changes only the part after the #, and the page is not loaded again.
window.addEventListener('hashchange', () => update(fetchCustomerQuote()));

update(fetchCustomerQuote());
