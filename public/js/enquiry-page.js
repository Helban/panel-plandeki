import { actionButton, actionLink } from './action.js';
import { addressOf } from './address.js';
import { element } from './dom.js';
import { enquiryLine, showFirstMissing } from './enquiry-line.js';
import { formatMoment } from './format.js';
import { lockedLines } from './locked-line.js';
import { message } from './message.js';
import { sums } from './sums.js';
import texts from './texts/pl.js';

const readAction = (enquiry, onRead) =>
  element(
    'div',
    { className: 'read-action' },
    actionButton({ id: 'read-enquiry', label: texts.readEnquiry, isPrimary: true }, () => onRead(enquiry.id)),
    element('span', { className: 'soft' }, texts.readHint),
  );

const editableLines = (lines, onCorrect) =>
  element(
    'div',
    { className: 'lines-area' },
    element('ol', { className: 'lines' }, ...lines.map((line) => enquiryLine(line, onCorrect))),
  );

/** What happened to the last quote, when the enquiry is open for corrections again. */
const lastQuote = ({ status, quote }) =>
  (status === 'read' && quote
    ? [element('p', { className: 'last-quote' }, texts.lastQuote[quote.status], ' ', element('a', { href: addressOf.quote(quote.number) }, texts.showQuote(quote.number)))]
    : []);

const lineList = (enquiry, onCorrect) => [
  element(
    'div',
    { className: 'lines-head' },
    element('h2', { id: 'lines', tabIndex: -1 }, texts.lines),
    element('p', { className: 'soft' }, enquiry.status === 'quoted' ? texts.linesLocked : texts.readingOrigins[enquiry.readingOrigin]),
  ),
  ...(enquiry.deadline ? [element('p', { className: 'soft' }, texts.deadline(enquiry.deadline))] : []),
  ...lastQuote(enquiry),
  enquiry.status === 'quoted' ? lockedLines(enquiry.lines) : editableLines(enquiry.lines, onCorrect),
];

const page = (enquiry, { onRead, onCorrect }) => [
  element('a', { className: 'back', href: addressOf.enquiryList }, texts.allEnquiries),
  element('h1', { id: 'page-title', tabIndex: -1 }, enquiry.subject),
  element('p', { className: 'soft' }, `${enquiry.customer.name}, ${enquiry.customer.person}, ${formatMoment(enquiry.receivedAt)}`),
  message(enquiry.body, enquiry.lines.map((line) => line.sourceText)),
  ...(enquiry.status === 'new' ? [readAction(enquiry, onRead)] : lineList(enquiry, onCorrect)),
];

const showMissing = (lines) => {
  const button = element('button', { type: 'button', id: 'show-missing' }, texts.showMissing);
  button.addEventListener('click', () => showFirstMissing(lines));
  return button;
};

const bar = ({ id, status, lines, total, quote }, { onPrepare }) => {
  if (status === 'new') return { text: [], actions: [] };
  if (!total) return { text: [element('p', {}, texts.completeToPrice)], actions: [showMissing(lines)] };
  return {
    text: [sums(total)],
    actions: [status === 'quoted'
      ? actionLink({ href: addressOf.quote(quote.number), label: texts.showQuote(quote.number), isPrimary: true })
      : actionButton({ id: 'prepare-quote', label: texts.prepareQuote, isPrimary: true }, () => onPrepare(id))],
  };
};

export const enquiryScreen = (enquiry, actions) => ({ page: page(enquiry, actions), bar: bar(enquiry, actions) });
