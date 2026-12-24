import { actionButton, actionLink } from './action.js';
import { addressOf } from './address.js';
import { customerLink } from './customer-link.js';
import { element } from './dom.js';
import { enquiryLine, showFirstMissing } from './enquiry-line.js';
import { formatMoment } from './format.js';
import { lockedLines } from './locked-line.js';
import { message } from './message.js';
import { addLineButton, readingNews } from './own-lines.js';
import { sums } from './sums.js';
import texts from './texts/pl.js';

const readAction = (enquiry, onRead) =>
  element(
    'div',
    { className: 'read-action' },
    actionButton({ id: 'read-enquiry', label: texts.readEnquiry, isPrimary: true }, () => onRead(enquiry.id)),
    element('span', { className: 'soft' }, texts.readHint),
  );

const editableLines = (enquiry, panel, actions) => {
  // The stored readings stay a clean first screen; anything read live or typed in may need a line less.
  const isOwn = enquiry.readingOrigin !== 'stored';
  const context = { catalogue: panel.catalogue, isOwn };
  return element(
    'div',
    { className: 'lines-area' },
    element('ol', { className: 'lines' }, ...enquiry.lines.map((line) => enquiryLine(line, context, actions))),
    ...(isOwn ? [element('div', { className: 'add-line' }, addLineButton(enquiry, actions.onAddLine))] : []),
  );
};

/** What happened to the last quote, when the enquiry is open for corrections again. */
const lastQuote = ({ status, quote }) =>
  (status === 'read' && quote
    ? [element('p', { className: 'last-quote' }, texts.lastQuote[quote.status], ' ', element('a', { href: addressOf.quote(quote.number) }, texts.showQuote(quote.number)))]
    : []);

/** A sample the visitor can still finish: one with a quote is locked. */
const openSample = (enquiries) =>
  enquiries.find(({ status }) => status === 'new')
  ?? enquiries.find(({ status, readingOrigin }) => status === 'read' && readingOrigin === 'stored');

const lineList = (enquiry, panel, actions) => [
  element(
    'div',
    { className: 'lines-head' },
    element('h2', { id: 'lines', tabIndex: -1 }, texts.lines),
    element('p', { className: 'soft' }, enquiry.status === 'quoted' ? texts.linesLocked : texts.readingOrigins[enquiry.readingOrigin]),
  ),
  ...readingNews(enquiry, openSample(panel.enquiries)),
  ...(enquiry.deadline ? [element('p', { className: 'soft' }, texts.deadline(enquiry.deadline))] : []),
  ...lastQuote(enquiry),
  enquiry.status === 'quoted' ? lockedLines(enquiry.lines) : editableLines(enquiry, panel, actions),
];

/**
 * The way to see what a change in the message does to the reading and to the price. It stands under the lines: right
 * after a reading a second press must not land on it, where "read" has just been.
 */
const tryAnother = (enquiry) =>
  element('p', { className: 'try-another' }, element('a', { id: 'try-another', className: 'button', href: addressOf.variantOf(enquiry.id) }, texts.compose.variant.title));

const senderOf = ({ customer, receivedAt }) => [
  customerLink(customer),
  ...[customer.person, formatMoment(receivedAt)].filter(Boolean).map((part) => `, ${part}`),
];

const page = (enquiry, panel, actions) => [
  element('a', { className: 'back', href: addressOf.enquiryList }, texts.allEnquiries),
  element('h1', { id: 'page-title', tabIndex: -1 }, enquiry.subject),
  element('p', { className: 'soft' }, ...senderOf(enquiry)),
  message(enquiry.body, enquiry.lines.map((line) => line.sourceText)),
  ...(enquiry.status === 'new' ? [readAction(enquiry, actions.onRead)] : [...lineList(enquiry, panel, actions), tryAnother(enquiry)]),
];

const showMissing = (lines) => {
  const button = element('button', { type: 'button', id: 'show-missing' }, texts.showMissing);
  button.addEventListener('click', () => showFirstMissing(lines));
  return button;
};

const bar = ({ id, status, lines, total, quote }, { onPrepare }) => {
  if (status === 'new') return { text: [], actions: [] };
  if (lines.length === 0) return { text: [element('p', {}, texts.addLineToPrice)], actions: [] };
  if (!total) return { text: [element('p', {}, texts.completeToPrice)], actions: [showMissing(lines)] };
  return {
    text: [sums(total)],
    actions: [status === 'quoted'
      ? actionLink({ href: addressOf.quote(quote.number), label: texts.showQuote(quote.number), isPrimary: true })
      : actionButton({ id: 'prepare-quote', label: texts.prepareQuote, isPrimary: true }, () => onPrepare(id))],
  };
};

export const enquiryScreen = (enquiry, panel, actions) => ({ page: page(enquiry, panel, actions), bar: bar(enquiry, actions) });
