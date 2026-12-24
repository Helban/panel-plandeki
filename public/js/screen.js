import { placeAt } from './address.js';
import { bellScreen, closeBell } from './bell-page.js';
import { composeScreen } from './compose-page.js';
import { customerScreen } from './customer-page.js';
import { crewOrderScreen } from './crew-order-page.js';
import { enquiryList } from './enquiry-list.js';
import { enquiryScreen } from './enquiry-page.js';
import { orderListScreen } from './order-list-page.js';
import { orderScreen } from './order-page.js';
import { quoteScreen } from './quote-page.js';
import { todayScreen } from './today-page.js';

const enquiriesWith = (panel, openId, screen) => ({
  section: 'enquiries',
  list: enquiryList(panel.enquiries, openId),
  ...screen,
});

const ordersWith = (panel, key, actions) => {
  const order = panel.orders.find(({ number }) => String(number) === key);
  const open = panel.role === 'crew' ? crewOrderScreen : orderScreen;
  return { section: 'orders', isList: false, list: [], ...(order ? open(order, actions) : orderListScreen(panel, actions)) };
};

const composeWith = (panel, key, actions) => {
  // Without its document a message would be read as another enquiry.
  const original = panel.enquiries.find(({ id, document }) => id === key && !document) ?? null;
  return enquiriesWith(panel, original?.id, { isList: false, ...composeScreen(original, panel.role, actions) });
};

const openBell = (panel) => ({
  section: null, isList: false, list: panel.role === 'crew' ? [] : enquiryList(panel.enquiries, null), ...bellScreen(panel),
});

/**
 * An address that leads nowhere opens the nearest thing there is: the first enquiry, or the list of orders.
 * For the crew everything but the orders leads nowhere.
 */
export const screenAt = (hash, panel, actions) => {
  const { screen, key } = placeAt(hash);
  if (screen === 'bell') return openBell(panel);
  closeBell();
  if (panel.role === 'crew' || screen === 'orderList' || screen === 'order') return ordersWith(panel, screen === 'order' ? key : null, actions);
  if (screen === 'today' && panel.today) return { section: 'today', isList: false, list: [], ...todayScreen(panel, key) };
  if (screen === 'compose') return composeWith(panel, key, actions);
  const customer = screen === 'customer' && panel.customers.find(({ id }) => id === key);
  if (customer) return { section: null, isList: false, list: enquiryList(panel.enquiries, null), ...customerScreen(customer, panel) };

  const quote = screen === 'quote' && panel.quotes.find(({ number }) => String(number) === key);
  if (quote) {
    return enquiriesWith(panel, quote.enquiry.id, { isList: false, ...quoteScreen(quote, panel, actions) });
  }
  const enquiry = panel.enquiries.find(({ id }) => id === key) ?? panel.enquiries[0];
  return enquiriesWith(panel, enquiry.id, { isList: screen === 'enquiryList', ...enquiryScreen(enquiry, panel, actions) });
};
