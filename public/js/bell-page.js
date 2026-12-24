import { addressOf } from './address.js';
import { element } from './dom.js';
import { historyList, historyRowOf } from './history-list.js';
import texts from './texts/pl.js';

let opened = null;

/** The news stays marked as long as the person is looking at it, although the bell is already quiet. */
const seenBefore = ({ role, bell }) => {
  if (opened?.role !== role) opened = { role, seenAt: bell.seenAt };
  return opened.seenAt;
};

export const closeBell = () => { opened = null; };

/** Leads to the furthest thing the enquiry has grown into. */
const placeOf = ({ enquiry, quoteNumber, orderNumber }) => {
  if (orderNumber) return addressOf.order(orderNumber);
  return quoteNumber ? addressOf.quote(quoteNumber) : addressOf.enquiry(enquiry.id);
};

const newsItem = (news, { orders, isNew }) => {
  const order = orders.find(({ number }) => number === news.orderNumber);
  const mark = isNew ? [element('span', { className: 'status is-new' }, texts.unread)] : [];
  const row = historyRowOf(news, { href: placeOf(news), subject: news.enquiry.subject, order }, ...mark);
  row.classList.toggle('is-new', isNew);
  return row;
};

export const bellScreen = (panel) => {
  const seenAt = seenBefore(panel);
  const { items } = panel.bell;
  return {
    page: [
      element('h1', { id: 'page-title', tabIndex: -1 }, texts.bell.title),
      element('p', { className: 'soft' }, texts.bell.about[panel.role]),
      items.length > 0
        ? historyList(items.map((news) => newsItem(news, { orders: panel.orders, isNew: news.at > seenAt })))
        : element('p', {}, texts.bell.empty),
    ],
    bar: { text: [], actions: [] },
  };
};
