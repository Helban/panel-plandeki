import { pagesIn, language } from './language.js';
import texts from './texts.js';

const { screens, todayLists, starts } = texts.addresses;

/** Every screen has its own address after the #, so "back", a refresh and a copied address all work. */
export const addressOf = {
  enquiryList: `#${screens.enquiryList}`,
  newEnquiry: `#${screens.compose}`,
  variantOf: (id) => `#${screens.compose}/${id}`,
  enquiry: (id) => `#${screens.enquiry}/${id}`,
  quote: (number) => `#${screens.quote}/${number}`,
  orderList: `#${screens.orderList}`,
  order: (number) => `#${screens.order}/${number}`,
  bell: `#${screens.bell}`,
  customer: (id) => `#${screens.customer}/${id}`,
  today: `#${screens.today}`,
  todayList: (name) => `#${screens.today}/${todayLists[name]}`,
};

/** The same for a page that is not the panel itself. */
export const inPanel = (address) => `${pagesIn(language).panel}${address}`;

// What follows the name of a screen in its address.
const NOTHING = String.raw`\/?`;
const KEY = String.raw`\/(.+)`;
const ANY_KEY = String.raw`\/(.*)`;
const REST = {
  enquiryList: NOTHING, compose: `(?:${KEY})?`, enquiry: KEY, quote: ANY_KEY, orderList: NOTHING, order: ANY_KEY, bell: NOTHING, customer: KEY, today: `(?:${ANY_KEY})?`,
};
const PLACES = Object.entries(REST).map(([screen, rest]) => ({ screen, pattern: new RegExp(`^#${screens[screen]}${rest}$`) }));

export const placeAt = (hash) => {
  for (const { screen, pattern } of PLACES) {
    const match = hash.match(pattern);
    if (match) return { screen, key: match[1] };
  }
  return { screen: 'enquiry' };
};

/** Returns undefined for an address that names no list. */
export const todayListAt = (key) => Object.keys(todayLists).find((name) => todayLists[name] === key);

const STARTS = {
  [starts.enquiry]: (enquiries) => addressOf.enquiry((enquiries.find(({ status }) => status === 'new') ?? enquiries[0]).id),
  [starts.orders]: () => addressOf.orderList,
};

const startIn = (search) => {
  const start = new URLSearchParams(search).get('start');
  return Object.hasOwn(STARTS, start ?? '') ? STARTS[start] : null;
};

/** Whoever comes to see the orders came for a panel with roles. */
export const asksForOrders = (search) => startIn(search) === STARTS[starts.orders];

export const asksForStart = (search) => startIn(search) !== null;

/** The two ways into the demo: `?start=zapytanie` and `?start=zlecenia`, or `enquiry` and `orders`. Returns null for any other. */
export const startAddress = (search, enquiries) => startIn(search)?.(enquiries) ?? null;
