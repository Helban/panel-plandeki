import { addressOf } from './address.js';
import { areaOf } from './area.js';
import { element } from './dom.js';
import { formatDecimal } from './format.js';
import { dayText, isLate, moveButtons, STAGES } from './order-facts.js';
import texts from './texts/pl.js';

const amountOf = ({ lines }) => {
  const pieces = lines.reduce((sum, { quantity }) => sum + quantity, 0);
  const area = lines.reduce((sum, line) => sum + areaOf(line), 0);
  return texts.orderAmount(pieces, formatDecimal(area));
};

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

const orderRow = (order, onMove) =>
  element(
    'li',
    { className: 'order-row', id: `order-${order.number}` },
    element(
      'div',
      {},
      element('a', { className: 'subject', href: addressOf.order(order.number) }, order.enquiry.subject),
      element('p', {}, order.customer.name || texts.unnamedCustomer),
    ),
    element('p', { className: 'soft' }, amountOf(order)),
    element('p', { className: isLate(order) ? 'late' : '' }, dayText(order)),
    moveControl(order, onMove),
  );

/** The nearest day first; an order without a day waits at the end. */
export const byDay = (a, b) => (a.day || '9').localeCompare(b.day || '9') || a.number - b.number;

const stageGroup = (stage, orders, onMove) => {
  const inStage = orders.filter((order) => order.stage === stage).toSorted(byDay);
  return element(
    'section',
    {},
    element('h2', {}, texts.stageGroups[stage], element('span', { className: 'count' }, String(inStage.length))),
    inStage.length > 0
      ? element('ul', { className: 'orders' }, ...inStage.map((order) => orderRow(order, onMove)))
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

export const orderListScreen = ({ enquiries, orders }, { onMove }) => ({
  page: [
    element('h1', { id: 'page-title', tabIndex: -1 }, texts.sections.orders),
    ...unreadEnquiries(enquiries),
    element('div', { className: 'stages' }, ...STAGES.map((stage) => stageGroup(stage, orders, onMove))),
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
