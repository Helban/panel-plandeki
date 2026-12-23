import { element } from './dom.js';
import { enquiryLine, showFirstMissing } from './enquiry-line.js';
import { formatMoney, formatReceived } from './format.js';
import { message } from './message.js';
import texts from './texts/pl.js';

const readAction = (enquiry, onRead) => {
  const button = element('button', { type: 'button', className: 'primary', id: 'read-enquiry' }, texts.readEnquiry);
  // Not `disabled`: that would drop the keyboard focus before the lines appear.
  button.addEventListener('click', () => {
    button.setAttribute('aria-disabled', 'true');
    onRead(enquiry.id);
  }, { once: true });
  return element('div', { className: 'read-action' }, button, element('span', { className: 'soft' }, texts.readHint));
};

const lineList = (enquiry, onCorrect) => [
  element(
    'div',
    { className: 'lines-head' },
    element('h2', { id: 'lines', tabIndex: -1 }, texts.lines),
    element('p', { className: 'soft' }, texts.readingOrigins[enquiry.readingOrigin]),
  ),
  element(
    'div',
    { className: 'lines-area' },
    element('ol', { className: 'lines' }, ...enquiry.lines.map((line) => enquiryLine(line, onCorrect))),
  ),
];

export const enquiryPage = (enquiry, { onRead, onCorrect }) => [
  element('a', { className: 'back', href: '#zapytania' }, texts.allEnquiries),
  element('h1', { id: 'enquiry-title', tabIndex: -1 }, enquiry.subject),
  element('p', { className: 'soft' }, `${enquiry.customer.name}, ${enquiry.customer.person}, ${formatReceived(enquiry.receivedAt)}`),
  message(enquiry.body, enquiry.lines.map((line) => line.sourceText)),
  ...(enquiry.status === 'new' ? [readAction(enquiry, onRead)] : lineList(enquiry, onCorrect)),
];

const sum = (name, amount, className = '') =>
  element('div', { className }, element('dt', {}, name), element('dd', {}, formatMoney(amount)));

const missingHint = (lines) => {
  const button = element('button', { type: 'button', id: 'show-missing' }, texts.showMissing);
  button.addEventListener('click', () => showFirstMissing(lines));
  return element('div', { className: 'to-complete' }, element('p', {}, texts.completeToPrice), button);
};

export const totalBar = ({ status, lines, total }) => {
  if (status === 'new') return [];
  if (!total) return [missingHint(lines)];
  return [
    element(
      'dl',
      { className: 'sums' },
      sum(texts.net, total.net),
      sum(texts.vat, total.vat),
      sum(texts.gross, total.gross, 'gross'),
    ),
  ];
};
