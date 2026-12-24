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
};

const PLACES = [
  { screen: 'enquiryList', pattern: /^#zapytania\/?$/ },
  { screen: 'compose', pattern: /^#nowe-zapytanie(?:\/(.+))?$/ },
  { screen: 'enquiry', pattern: /^#zapytanie\/(.+)$/ },
  { screen: 'quote', pattern: /^#oferta\/(.*)$/ },
  { screen: 'orderList', pattern: /^#zlecenia\/?$/ },
  { screen: 'order', pattern: /^#zlecenie\/(.*)$/ },
  { screen: 'bell', pattern: /^#powiadomienia\/?$/ },
];

export const placeAt = (hash) => {
  for (const { screen, pattern } of PLACES) {
    const match = hash.match(pattern);
    if (match) return { screen, key: match[1] };
  }
  return { screen: 'enquiry' };
};

const STARTS = {
  zapytanie: (enquiries) => addressOf.enquiry((enquiries.find(({ status }) => status === 'new') ?? enquiries[0]).id),
  zlecenia: () => addressOf.orderList,
};

const startIn = (search) => {
  const start = new URLSearchParams(search).get('start');
  return Object.hasOwn(STARTS, start ?? '') ? STARTS[start] : null;
};

export const asksForStart = (search) => startIn(search) !== null;

/** The two ways into the demo: `?start=zapytanie` and `?start=zlecenia`. Returns null for any other. */
export const startAddress = (search, enquiries) => startIn(search)?.(enquiries) ?? null;
