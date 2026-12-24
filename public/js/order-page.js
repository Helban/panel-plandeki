import { actionButton } from './action.js';
import { addressOf } from './address.js';
import { element } from './dom.js';
import { customerLink } from './customer-link.js';
import { eventSentence, historyList, historyRow } from './history-list.js';
import { lockedLines } from './locked-line.js';
import { dayText, moveButtons, orderStatus } from './order-facts.js';
import { sums } from './sums.js';
import texts from './texts/pl.js';

const stageFact = (order, onMove) => [
  element('h2', {}, texts.stage),
  element('p', { id: 'order-stage', tabIndex: -1 }, orderStatus(order)),
  element('p', { id: 'move-label', className: 'soft' }, texts.move),
  element('div', { className: 'choices' }, ...moveButtons(order, onMove)),
];

/** Saved with a button, not on every change: a date typed by hand is a valid date long before it is finished. */
const dayFact = (order, onSetDay) => {
  const label = order.hasInstallation ? texts.installationDay : texts.collectionDay;
  const field = element('input', { type: 'date', id: 'order-day', defaultValue: order.day });
  const form = element(
    'form',
    { className: 'day-form' },
    field,
    element('button', { type: 'submit', id: 'save-day' }, texts.saveDay),
    // Safari treats a date field a person has emptied as a mistake and does not send it.
    ...(order.day ? [actionButton({ id: 'remove-day', label: texts.removeDay }, () => onSetDay(order.number, ''))] : []),
  );
  const unsaved = element('p', { id: 'unsaved-day', className: 'late', hidden: true }, texts.dayNotSaved);
  const showUnsaved = () => { unsaved.hidden = field.value === order.day; };
  field.addEventListener('input', showUnsaved);
  field.addEventListener('restored', showUnsaved);
  form.addEventListener('submit', (submission) => {
    submission.preventDefault();
    onSetDay(order.number, field.value);
  });
  return [
    element('h2', {}, element('label', { htmlFor: field.id }, label)),
    element('p', { id: 'saved-day', className: order.isLate ? 'late' : '' }, dayText(order)),
    form,
    unsaved,
  ];
};

const addressFact = ({ hasInstallation, address, customer }) => [
  element('h2', {}, hasInstallation ? texts.installationAddress : texts.customerAddress),
  element('p', {}, customerLink(customer)),
  element('p', {}, address || texts.noAddress),
  element('p', {}, [customer.person, customer.phone].filter(Boolean).join(', ')),
];

export const orderScreen = (order, { onMove, onSetDay }) => ({
  page: [
    element('a', { className: 'back-link', href: addressOf.orderList }, texts.allOrders),
    element('h1', { id: 'page-title', tabIndex: -1 }, order.enquiry.subject),
    element(
      'p',
      { className: 'sources' },
      texts.orderTitle(order.number),
      element('a', { href: addressOf.enquiry(order.enquiry.id) }, texts.showEnquiry),
      element('a', { href: addressOf.quote(order.number) }, texts.showQuote(order.number)),
    ),
    element(
      'div',
      { className: 'facts' },
      element('section', {}, ...stageFact(order, onMove)),
      element('section', {}, ...dayFact(order, onSetDay)),
      element('section', {}, ...addressFact(order)),
    ),
    element('h2', { id: 'lines', tabIndex: -1 }, texts.lines),
    lockedLines(order.lines),
    element('h2', { className: 'history-title' }, texts.historyTitle),
    historyList(order.history.map((event) => historyRow(event, eventSentence(event, order)))),
  ],
  bar: { text: [sums(order.total)], actions: [] },
});
