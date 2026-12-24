import { addressOf } from './address.js';
import { element } from './dom.js';
import { historyList, historyRowOf } from './history-list.js';
import { recordListOfOne } from './record-rows.js';
import texts from './texts/pl.js';

const words = texts.customerCard;

const contact = (customer) =>
  element(
    'dl',
    { className: 'contact' },
    ...['person', 'email', 'phone', 'taxId', 'address'].map((field) =>
      element('div', {}, element('dt', {}, words[field]), element('dd', {}, customer[field] || words.notGiven))),
  );

const recordsOf = (customer, kind, records) => {
  const own = records.filter((record) => record.customer.id === customer.id);
  return [
    element('h2', { id: `customer-${kind}` }, words[kind], element('span', { className: 'count' }, String(own.length))),
    own.length > 0 ? recordListOfOne(kind, own) : element('p', { className: 'soft empty-stage' }, words.none),
  ];
};

export const customerScreen = (customer, { enquiries, quotes, orders }) => {
  const orderOf = (event) => orders.find((order) => order.enquiry.id === event.enquiry.id);
  return {
    page: [
      element('a', { className: 'back', href: addressOf.enquiryList }, texts.allEnquiries),
      element('h1', { id: 'page-title', tabIndex: -1 }, customer.name || texts.unnamedCustomer),
      element('h2', {}, words.contact),
      contact(customer),
      ...recordsOf(customer, 'enquiries', enquiries),
      ...recordsOf(customer, 'quotes', quotes),
      ...recordsOf(customer, 'orders', orders),
      element('h2', { className: 'history-title' }, words.history),
      historyList(customer.history.map((event) => historyRowOf(event, { href: addressOf.enquiry(event.enquiry.id), order: orderOf(event) }))),
    ],
    bar: { text: [], actions: [] },
  };
};
