import { actionButton, actionLink } from './action.js';
import { addressOf } from './address.js';
import { acceptQuote, fetchCustomerQuote, rejectQuote } from './customer-api.js';
import { element, showLoaded } from './dom.js';
import { formatDay } from './format.js';
import { keepFocus } from './keep-focus.js';
import { lockedLines } from './locked-line.js';
import { onReturn } from './on-return.js';
import { pointerReleased } from './pointer.js';
import { PanelError } from './request.js';
import { sums } from './sums.js';
import texts from './texts/pl.js';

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

/** Takes the place of the buttons, so the person sees it where they have just pressed. */
const answerGiven = ({ status, answeredAt }) =>
  element('p', { id: 'answer-given', className: 'answer-given', tabIndex: -1 }, texts.answerGiven[status](formatDay(answeredAt)));

/** Only for the owner of the copy, right under the confirmation: this is where the way back to the panel is looked for. */
const orderLink = ({ quote, isOwner }) =>
  (isOwner && quote.status === 'accepted' ? [actionLink({ href: `/${addressOf.order(quote.number)}`, label: texts.showOrder, isPrimary: true })] : []);

const quotePage = ({ quote, isOwner }) => {
  const isOpen = quote.status === 'sent';
  return [
    element('h1', {}, texts.quoteTitle(quote.number)),
    element('p', { className: 'soft' }, formatDay(quote.sentAt)),
    element('address', {}, element('strong', {}, quote.customer.name || texts.unnamedCustomer), quote.customer.person, element('br'), quote.customer.address),
    lockedLines(quote.lines),
    sums(quote.total),
    ...(isOpen ? [] : [answerGiven(quote)]),
    element('div', { className: 'answer' }, ...(isOpen ? answerButtons() : orderLink({ quote, isOwner })), printButton()),
  ];
};

/** Shown only to the owner of the copy: a customer with the link must not learn about the panel. */
const demoBarContent = ({ number, status }) => [
  element('p', {}, texts.demoBar[status]),
  status === 'accepted'
    ? element('a', { id: 'show-order', className: 'button', href: `/${addressOf.order(number)}` }, texts.showOrder)
    : element('a', { href: `/${addressOf.quote(number)}` }, texts.demoBar.back),
];

const draw = () => {
  document.title = visit ? texts.customerPageTitle(visit.quote.number) : document.title;
  // The owner keeps the way back even when the link has just died.
  demoBar.replaceChildren(...(visit?.isOwner ? demoBarContent(visit.quote) : []));
  pageArea.replaceChildren(...(visit && isLinkAlive ? quotePage(visit) : []));
};

const update = async (pendingVisit) => {
  const statusBefore = visit?.quote.status;
  let notice = [];
  try {
    visit = await pendingVisit;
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
