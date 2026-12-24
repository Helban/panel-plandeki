import { actionButton, actionLink } from './action.js';
import { addressOf } from './address.js';
import { customerAddress } from './customer-api.js';
import { announce, element } from './dom.js';
import { formatMoment } from './format.js';
import { lockedLines } from './locked-line.js';
import { quoteStatus } from './status.js';
import { sums } from './sums.js';
import texts from './texts/pl.js';

const copyLink = async (field, answer) => {
  try {
    await navigator.clipboard.writeText(field.value);
    answer.textContent = texts.linkCopied;
  } catch (error) {
    // The browser refused the clipboard, so the person copies the selected text.
    if (!(error instanceof DOMException)) throw error;
    field.select();
    answer.textContent = texts.linkSelected;
  }
  announce(answer.textContent);
};

const linkField = (address) => {
  const field = element('input', { id: 'customer-link', type: 'url', readOnly: true, value: address });
  const answer = element('p', { className: 'soft' });
  const button = element('button', { type: 'button', id: 'copy-link' }, texts.copyLink);
  button.addEventListener('click', () => copyLink(field, answer));
  field.addEventListener('focus', () => field.select());
  return element(
    'div',
    { className: 'customer-link' },
    element('label', { htmlFor: field.id }, texts.customerLink),
    element('div', { className: 'link-row' }, field, button),
    answer,
  );
};

const moment = ({ status, createdAt, sentAt, answeredAt }) => {
  if (status === 'sent') return texts.sentOn(formatMoment(sentAt));
  if (answeredAt) return texts.answeredOn(formatMoment(answeredAt));
  return texts.preparedOn(formatMoment(createdAt));
};

/** Only a quote without an answer can be taken back. */
const takeBack = ({ number, status }, onWithdraw) => {
  const label = { draft: texts.backToCorrections, sent: texts.withdrawQuote }[status];
  return label ? [actionButton({ id: 'withdraw-quote', label }, () => onWithdraw(number))] : [];
};

const page = (quote, address, { onWithdraw }) => [
  element('a', { className: 'back-link', href: addressOf.enquiry(quote.enquiry.id) }, texts.backToEnquiry(quote.enquiry.subject)),
  element('h1', { id: 'page-title', tabIndex: -1 }, texts.quoteTitle(quote.number)),
  element('p', { className: 'soft' }, [quote.customer.name || texts.unnamedCustomer, quote.customer.person, moment(quote)].filter(Boolean).join(', ')),
  element(
    'div',
    { className: 'quote-state' },
    element('p', {}, quoteStatus(quote.status), texts.quoteState[quote.status]),
    ...takeBack(quote, onWithdraw),
  ),
  ...(quote.status === 'sent' ? [linkField(new URL(address, location.href).href)] : []),
  element('h2', { id: 'lines', tabIndex: -1 }, texts.lines),
  lockedLines(quote.lines),
];

const barActions = ({ number, status, linkSecret }, address, { onSend }) => {
  if (status === 'draft') {
    return [actionButton({ id: 'send-quote', label: texts.sendQuote, isPrimary: true }, () => onSend(number))];
  }
  return [
    ...(linkSecret ? [actionLink({ href: address, label: texts.viewAsCustomer, isPrimary: status === 'sent' })] : []),
    ...(status === 'accepted' ? [actionLink({ href: addressOf.order(number), label: texts.showOrder, isPrimary: true })] : []),
  ];
};

export const quoteScreen = (quote, copyId, actions) => {
  const address = customerAddress(copyId, quote.linkSecret);
  return {
    page: page(quote, address, actions),
    bar: { text: [sums(quote.total)], actions: barActions(quote, address, actions) },
  };
};
