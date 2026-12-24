const TODAY_LISTS = {
  unanswered: 'bez-odpowiedzi',
  toApprove: 'do-zatwierdzenia',
  thisWeek: 'w-tym-tygodniu',
  late: 'spoznione',
  accepted: 'przyjete',
};

/** Every screen has its own address after the #, so "back", a refresh and a copied address all work. */
export const addressOf = {
  enquiryList: '#zapytania',
  newEnquiry: '#nowe-zapytanie',
  variantOf: (id) => `#nowe-zapytanie/${id}`,
  enquiry: (id) => `#zapytanie/${id}`,
  quote: (number) => `#oferta/${number}`,
  orderList: '#zlecenia',
  order: (number) => `#zlecenie/${number}`,
  bell: '#powiadomienia',
  customer: (id) => `#klient/${id}`,
  today: '#dzis',
  todayList: (name) => `#dzis/${TODAY_LISTS[name]}`,
};

const PLACES = [
  { screen: 'enquiryList', pattern: /^#zapytania\/?$/ },
  { screen: 'compose', pattern: /^#nowe-zapytanie(?:\/(.+))?$/ },
  { screen: 'enquiry', pattern: /^#zapytanie\/(.+)$/ },
  { screen: 'quote', pattern: /^#oferta\/(.*)$/ },
  { screen: 'orderList', pattern: /^#zlecenia\/?$/ },
  { screen: 'order', pattern: /^#zlecenie\/(.*)$/ },
  { screen: 'bell', pattern: /^#powiadomienia\/?$/ },
  { screen: 'customer', pattern: /^#klient\/(.+)$/ },
  { screen: 'today', pattern: /^#dzis(?:\/(.*))?$/ },
];

export const placeAt = (hash) => {
  for (const { screen, pattern } of PLACES) {
    const match = hash.match(pattern);
    if (match) return { screen, key: match[1] };
  }
  return { screen: 'enquiry' };
};

/** Returns undefined for an address that names no list. */
export const todayListAt = (key) => Object.keys(TODAY_LISTS).find((name) => TODAY_LISTS[name] === key);

const STARTS = {
  zapytanie: (enquiries) => addressOf.enquiry((enquiries.find(({ status }) => status === 'new') ?? enquiries[0]).id),
  zlecenia: () => addressOf.orderList,
};

const startIn = (search) => {
  const start = new URLSearchParams(search).get('start');
  return Object.hasOwn(STARTS, start ?? '') ? STARTS[start] : null;
};

/** Whoever comes to see the orders came for a panel with roles. */
export const asksForOrders = (search) => startIn(search) === STARTS.zlecenia;

export const asksForStart = (search) => startIn(search) !== null;

/** The two ways into the demo: `?start=zapytanie` and `?start=zlecenia`. Returns null for any other. */
export const startAddress = (search, enquiries) => startIn(search)?.(enquiries) ?? null;
