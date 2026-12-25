import { actionButton, actionLink } from './action.js';
import { addressOf } from './address.js';
import { customerAddress, linkOf } from './customer-api.js';
import { customerLink } from './customer-link.js';
import { announce, element } from './dom.js';
import { formatMoment } from './format.js';
import { lockedLines } from './locked-line.js';
import { quoteFile } from './quote-file.js';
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

const APPROVED = 'approved';

/** A draft the owner has agreed to is still a draft, but the office has to see that it may go out. */
const stateText = ({ status, approvedAt }) => texts.quoteState[status === 'draft' && approvedAt ? APPROVED : status];

const moment = ({ status, createdAt, sentAt, answeredAt }) => {
  if (status === 'sent') return texts.sentOn(formatMoment(sentAt));
  if (answeredAt) return texts.answeredOn(formatMoment(answeredAt));
  return texts.preparedOn(formatMoment(createdAt));
};

/** Only a quote without an answer can be taken back. */
const takeBack = ({ number, status }, role, onWithdraw) => {
  const label = {
    draft: texts.backToCorrections,
    waiting: role === 'owner' ? texts.returnQuote : texts.backToCorrections,
    sent: texts.withdrawQuote,
  }[status];
  return label ? [actionButton({ id: 'withdraw-quote', label }, () => onWithdraw(number))] : [];
};

/** The same file the customer gets, by the same link. Before the quote is sent there is no link, and nothing may go out. */
const fileArea = (quote, link) => {
  if (!quote.linkSecret) return [];
  const { button, news } = quoteFile(quote, { link, otherWay: texts.quoteFile.printAsCustomer });
  return [element('div', { className: 'quote-file' }, button, news)];
};

const page = (quote, { role, address, link }, { onWithdraw }) => [
  element('a', { className: 'back-link', href: addressOf.enquiry(quote.enquiry.id) }, texts.backToEnquiry(quote.enquiry.subject)),
  element('h1', { id: 'page-title', tabIndex: -1 }, texts.quoteTitle(quote.number)),
  element('p', { className: 'soft' }, customerLink(quote.customer), ...[quote.customer.person, moment(quote)].filter(Boolean).map((part) => `, ${part}`)),
  element(
    'div',
    { id: 'quote-state', className: 'quote-state', tabIndex: -1 },
    element('p', {}, quoteStatus(quote.status), stateText(quote)),
    ...takeBack(quote, role, onWithdraw),
  ),
  ...(quote.status === 'sent' ? [linkField(new URL(address, location.href).href)] : []),
  ...fileArea(quote, link),
  element('h2', { id: 'lines', tabIndex: -1 }, texts.lines),
  lockedLines(quote.lines),
];

const approvalAction = (number, role, { onApprove, onSwitchRole }) =>
  (role === 'owner'
    ? actionButton({ id: 'approve-quote', label: texts.approveQuote, isPrimary: true }, () => onApprove(number))
    : actionButton({ id: 'see-as-owner', label: texts.seeAsOwner, isPrimary: true }, () => onSwitchRole('owner')));

/** After the customer's "no" or a withdrawal the lines are open again. An older quote of the same enquiry leads nowhere. */
const correctionLink = ({ number, enquiry }, enquiries) => {
  const { status, quote } = enquiries.find(({ id }) => id === enquiry.id);
  return status === 'read' && quote.number === number
    ? [actionLink({ href: addressOf.enquiry(enquiry.id), label: texts.correctLines, isPrimary: true })]
    : [];
};

const barActions = (quote, { role, address, enquiries }, actions) => {
  const { number, status, linkSecret } = quote;
  if (status === 'waiting') return [approvalAction(number, role, actions)];
  if (status === 'draft') {
    return [actionButton({ id: 'send-quote', label: texts.sendQuote, isPrimary: true }, () => actions.onSend(number))];
  }
  return [
    ...(linkSecret ? [actionLink({ href: address, label: texts.viewAsCustomer, isPrimary: status === 'sent' })] : []),
    ...correctionLink(quote, enquiries),
    ...(status === 'accepted' ? [actionLink({ href: addressOf.order(number), label: texts.showOrder, isPrimary: true })] : []),
  ];
};

export const quoteScreen = (quote, { copy, role, enquiries }, actions) => {
  const viewer = { role, enquiries, address: customerAddress(copy, quote.linkSecret), link: linkOf(copy, quote.linkSecret) };
  return {
    page: page(quote, viewer, actions),
    bar: { text: [sums(quote.total)], actions: barActions(quote, viewer, actions) },
  };
};
