import { addressOf } from './address.js';
import { element } from './dom.js';
import { formatDay, formatMoney } from './format.js';
import { dayText, orderStatus } from './order-facts.js';
import { enquiryStatus, quoteStatus } from './status.js';
import texts from './texts/pl.js';

/** One line of a list: what it is, whose, how it is doing, and a day or an amount. `customer` stays out on the customer's own card. */
const recordRow = ({ id, href, title, customer, status, detail, isLate = false }) =>
  element(
    'li',
    { className: 'record' },
    element('span', {}, element('a', { id, className: 'subject', href }, title), ...(customer ? [element('span', { className: 'whose' }, customer)] : [])),
    status,
    element('span', { className: isLate ? 'detail late' : 'detail' }, detail),
  );

const nameOf = ({ name }) => name || texts.unnamedCustomer;

const enquiryRow = (enquiry) => ({
  id: `record-enquiry-${enquiry.id}`,
  href: addressOf.enquiry(enquiry.id),
  title: enquiry.subject,
  customer: nameOf(enquiry.customer),
  status: enquiryStatus(enquiry),
  detail: formatDay(enquiry.receivedAt),
});

const quoteRow = (quote) => ({
  id: `record-quote-${quote.number}`,
  href: addressOf.quote(quote.number),
  title: `${texts.quoteTitle(quote.number)}, ${quote.enquiry.subject}`,
  customer: nameOf(quote.customer),
  status: quoteStatus(quote.status),
  detail: formatMoney(quote.total.net),
});

const orderRow = (order) => ({
  id: `record-order-${order.number}`,
  href: addressOf.order(order.number),
  title: `${texts.orderTitle(order.number)}, ${order.enquiry.subject}`,
  customer: nameOf(order.customer),
  status: orderStatus(order),
  detail: dayText(order),
  isLate: order.isLate,
});

const ROWS = { enquiries: enquiryRow, quotes: quoteRow, orders: orderRow };

/** `kind` is enquiries, quotes or orders. */
export const recordList = (kind, records) =>
  element('ul', { className: 'records' }, ...records.map((record) => recordRow(ROWS[kind](record))));

export const recordListOfOne = (kind, records) =>
  element('ul', { className: 'records' }, ...records.map((record) => recordRow({ ...ROWS[kind](record), customer: null })));
