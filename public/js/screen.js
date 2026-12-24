import { placeAt } from './address.js';
import { composeScreen } from './compose-page.js';
import { enquiryList } from './enquiry-list.js';
import { enquiryScreen } from './enquiry-page.js';
import { orderListScreen } from './order-list-page.js';
import { orderScreen } from './order-page.js';
import { quoteScreen } from './quote-page.js';

const enquiriesWith = (panel, openId, screen) => ({
  section: 'enquiries',
  list: enquiryList(panel.enquiries, openId),
  ...screen,
});

/** An address that leads nowhere opens the nearest thing there is: the first enquiry, or the list of orders. */
export const screenAt = (hash, panel, actions) => {
  const { screen, key } = placeAt(hash);
  if (screen === 'orderList' || screen === 'order') {
    const order = panel.orders.find(({ number }) => String(number) === key);
    return { section: 'orders', isList: false, list: [], ...(order ? orderScreen(order, actions) : orderListScreen(panel, actions)) };
  }

  if (screen === 'compose') {
    const original = panel.enquiries.find(({ id }) => id === key) ?? null;
    return enquiriesWith(panel, original?.id, { isList: false, ...composeScreen(original, actions) });
  }

  const quote = screen === 'quote' && panel.quotes.find(({ number }) => String(number) === key);
  if (quote) {
    return enquiriesWith(panel, quote.enquiry.id, { isList: false, ...quoteScreen(quote, panel.copy, actions) });
  }
  const enquiry = panel.enquiries.find(({ id }) => id === key) ?? panel.enquiries[0];
  return enquiriesWith(panel, enquiry.id, { isList: screen === 'enquiryList', ...enquiryScreen(enquiry, panel, actions) });
};
