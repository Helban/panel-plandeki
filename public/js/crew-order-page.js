import { addressOf } from './address.js';
import { element } from './dom.js';
import { lockedLines } from './locked-line.js';
import { dayText, moveButtons, orderStatus } from './order-facts.js';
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
      element('strong', { className: order.isLate ? 'late' : '' }, dayText(order)),
    ),
    where(order),
    element('p', { id: 'order-stage', tabIndex: -1 }, orderStatus(order)),
    element('div', { className: 'choices stage-choices', role: 'group', ariaLabel: texts.move }, ...moveButtons(order, onMove)),
    element('h2', { id: 'lines', tabIndex: -1 }, texts.lines),
    lockedLines(order.lines),
  ],
  bar: { text: [], actions: [] },
});
