import { addressOf } from './address.js';
import { element } from './dom.js';
import { lockedLines } from './locked-line.js';
import { plannedDay, stageChoices } from './order-facts.js';
import texts from './texts/pl.js';

const where = ({ hasInstallation, address, customer }) =>
  element(
    'address',
    {},
    element('strong', {}, hasInstallation ? texts.installationAddress : texts.customerAddress),
    element('span', {}, address || texts.noAddress),
    element('span', {}, [customer.name || texts.unnamedCustomer, customer.person, customer.phone].filter(Boolean).join(', ')),
  );

/** An order for somebody standing in a yard with a phone: when, where and one big button come first. */
export const crewOrderScreen = (order, { onMove }) => ({
  page: [
    element('a', { className: 'back-link', href: addressOf.orderList }, texts.allOrders),
    element('h1', { id: 'page-title', tabIndex: -1 }, order.enquiry.subject),
    element('p', { className: 'soft' }, texts.orderTitle(order.number)),
    element(
      'p',
      { className: 'crew-day' },
      order.hasInstallation ? texts.installationDay : texts.collectionDay,
      element(order.day ? 'strong' : 'span', { className: order.isLate ? 'late' : '' }, plannedDay(order)),
    ),
    where(order),
    stageChoices(order, onMove),
    element('h2', { id: 'lines', tabIndex: -1 }, texts.lines),
    lockedLines(order.lines),
  ],
  bar: { text: [], actions: [] },
});
