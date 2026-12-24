import { addressOf } from './address.js';
import { countMark } from './count-mark.js';
import { customerLink } from './customer-link.js';
import { exportButton } from './export-orders.js';
import { orderedArea, piecesOf } from './order-amounts.js';
import { element } from './dom.js';
import { formatDecimal } from './format.js';
import { dayText, moveButtons, STAGES } from './order-facts.js';
import texts from './texts/pl.js';

const amountOf = (order) => texts.orderAmount(piecesOf(order), formatDecimal(orderedArea(order)));

const moveControl = (order, onMove) => {
  const summary = element('summary', { id: `move-${order.number}` }, texts.move);
  summary.setAttribute('aria-label', texts.moveOrder(order.enquiry.subject));
  return element(
    'details',
    { className: 'move', name: 'move' },
    summary,
    element('div', { className: 'choices' }, ...moveButtons(order, onMove)),
  );
};

const orderRow = (order, { role, onMove }) =>
  element(
    'li',
    { className: 'order-row', id: `order-${order.number}` },
    element(
      'div',
      {},
      element('a', { id: `open-${order.number}`, className: 'subject', href: addressOf.order(order.number) }, order.enquiry.subject),
      element('p', {}, role === 'crew' ? order.customer.name || texts.unnamedCustomer : customerLink(order.customer, order.number)),
      ...(role === 'crew' ? [element('p', {}, order.address || texts.noAddress)] : []),
    ),
    element('p', { className: 'soft' }, amountOf(order)),
    element('p', { className: order.isLate ? 'late' : '' }, dayText(order)),
    moveControl(order, onMove),
  );

/** The nearest day first; an order without a day waits at the end. */
export const byDay = (a, b) => (a.day || '9').localeCompare(b.day || '9') || a.number - b.number;

const stageGroup = (stage, orders, viewer) => {
  const inStage = orders.filter((order) => order.stage === stage).toSorted(byDay);
  return element(
    'section',
    {},
    element('h2', {}, texts.stageGroups[stage], ...countMark(inStage.length)),
    inStage.length > 0
      ? element('ul', { className: 'orders' }, ...inStage.map((order) => orderRow(order, viewer)))
      : element('p', { className: 'soft empty-stage' }, texts.emptyStage),
  );
};

const unreadEnquiries = (enquiries) =>
  enquiries
    .filter(({ status }) => status === 'new')
    .map(({ id, subject, customer }) => element(
      'p',
      { className: 'unread' },
      element('span', { className: 'status is-new' }, texts.newEnquiry),
      element('a', { href: addressOf.enquiry(id) }, subject),
      element('span', { className: 'soft' }, customer.name || texts.unnamedCustomer),
    ));

/** The crew has no enquiries to read. */
export const orderListScreen = ({ role, enquiries = [], orders }, { onMove }) => ({
  page: [
    element('h1', { id: 'page-title', tabIndex: -1 }, texts.sections.orders),
    ...(role === 'crew' ? [] : [exportButton(orders)]),
    ...unreadEnquiries(enquiries),
    element('div', { className: 'stages' }, ...STAGES.map((stage) => stageGroup(stage, orders, { role, onMove }))),
  ],
  bar: { text: [], actions: [] },
});

/** The order has just jumped to another group, on a phone usually out of sight: brings it back and marks it. */
export const showMoved = (number) => {
  const row = document.getElementById(`order-${number}`);
  row.classList.add('is-moved');
  const { top, bottom } = row.getBoundingClientRect();
  if (top < 0 || bottom > window.innerHeight) row.scrollIntoView({ block: 'center' });
};
