import { eventRecord } from './history.js';
import { panelView } from './panel-view.js';
import { linesFromReading } from './reading.js';
import { PAST_ENQUIRIES, pastOrderRecords } from './sample-orders.js';
import { workingTime } from './sample-days.js';
import { SAMPLE_READINGS } from './sample-readings.js';

const HOUR_MS = 60 * 60 * 1000;
// Minutes after midnight UTC, inside office hours in Poland.
const RECEIVED_AT_MINUTES = 8 * 60 + 12;

// Invented on purpose and visibly so: example.com addresses, zero phone numbers, tax ids whose
// check digit is wrong and a town that does not exist.
const CUSTOMERS = [
  {
    id: 'siedem-sekow',
    name: 'Skład Drewna Siedem Sęków',
    person: 'Marek',
    email: 'plac.siedemsekow@example.com',
    phone: '000 000 001',
    tax_id: '0000000001',
    address: 'ul. Zmyślona 7, 00-000 Zmyślin',
  },
  {
    id: 'cztery-parasole',
    name: 'Kawiarnia Cztery Parasole',
    person: 'Iza',
    email: 'cztery.parasole@example.com',
    phone: '000 000 002',
    tax_id: '0000000002',
    address: 'Rynek Zmyślony 4, 00-000 Zmyślin',
  },
  {
    id: 'trzy-osie',
    name: 'Transport Trzy Osie',
    person: 'Dyspozytor',
    email: 'dyspozytor.trzyosie@example.com',
    phone: '000 000 003',
    tax_id: '0000000003',
    address: 'ul. Wymyślona 31, 00-000 Zmyślin',
  },
  {
    id: 'siedem-stogow',
    name: 'Gospodarstwo Siedem Stogów',
    person: 'Halina',
    email: 'siedem.stogow@example.com',
    phone: '000 000 004',
    tax_id: '0000000004',
    address: 'Zmyślin Dolny 12, 00-000 Zmyślin',
  },
];

// Invented prices, net, in grosze.
export const CATALOGUE = [
  { code: 'PL-650', name: 'Plandeka PVC 650 g', unit: 'm2', price_net: 4500 },
  { code: 'PL-PRZ', name: 'Plandeka przezroczysta', unit: 'm2', price_net: 6200 },
  { code: 'MONTAZ', name: 'Montaż u klienta', unit: 'piece', price_net: 12000 },
];

const CATALOGUE_CODES = CATALOGUE.map((item) => item.code);

const openEnquiries = (now) => [
  {
    id: 'wiata',
    customer_id: 'siedem-sekow',
    subject: 'Plandeki na wiatę',
    body: 'Dzień dobry, potrzebujemy plandek na wiatę magazynową. 6 sztuk 4 x 3 m, szare, oczka co 50 cm, '
      + 'i jedna większa na wjazd, szerokość 5 m, też szara. Montaż u nas na placu, najlepiej w ciągu trzech '
      + 'tygodni. Ile to wyjdzie?',
    status: 'new',
    received_at: now - 2 * HOUR_MS,
  },
  {
    id: 'ogrodek',
    customer_id: 'cztery-parasole',
    subject: 'Osłony ogródka na zimę',
    body: 'Hej, chcemy zasłonić ogródek od wiatru. Dwie plandeki przezroczyste 3,5 m na 2,2 m, oczka co 30 cm. '
      + 'Zawiesimy sami.',
    status: 'read',
    received_at: workingTime(now, -1, RECEIVED_AT_MINUTES + 95),
  },
  {
    id: 'naczepa',
    customer_id: 'trzy-osie',
    subject: 'Plandeka na przyczepę',
    body: 'Proszę o wycenę plandeki na przyczepę, 6 m x 2,5 m, granatowa, oczka co 25 cm. Jedna sztuka, odbiór '
      + 'własny.',
    status: 'read',
    received_at: workingTime(now, -3, RECEIVED_AT_MINUTES + 48),
  },
  {
    id: 'slomiane-bele',
    customer_id: 'siedem-stogow',
    subject: 'Przykrycie na bele',
    body: 'Dzień dobry, trzeba nam przykryć słomę. 3 plandeki 8 na 6 metrów, zielone, oczka co metr. Bez montażu.',
    status: 'read',
    received_at: workingTime(now, -5, RECEIVED_AT_MINUTES + 21),
  },
];

/** The records that reading an enquiry adds, or null when there is no stored reading for it. */
export const storedReadingOf = (enquiryId, now) => {
  if (!Object.hasOwn(SAMPLE_READINGS, enquiryId)) return null;
  const reading = SAMPLE_READINGS[enquiryId];
  return {
    readings: [{ enquiry_id: enquiryId, raw: JSON.stringify(reading), origin: 'typed', model: null, read_at: now }],
    enquiry_lines: linesFromReading(enquiryId, reading, CATALOGUE_CODES),
  };
};

const pastEnquiries = (now) =>
  PAST_ENQUIRIES.map(({ id, customer_id: customerId, subject, body, receivedDaysAgo }) =>
    ({ id, customer_id: customerId, subject, body, status: 'quoted', received_at: workingTime(now, -receivedDaysAgo, RECEIVED_AT_MINUTES) }));

const enquiryRecords = (now) => {
  const enquiries = [...openEnquiries(now), ...pastEnquiries(now)];
  const read = enquiries
    .filter((enquiry) => enquiry.status !== 'new')
    .map((enquiry) => storedReadingOf(enquiry.id, enquiry.received_at + HOUR_MS));
  return {
    customers: CUSTOMERS,
    catalogue_items: CATALOGUE,
    enquiries,
    readings: read.flatMap(({ readings }) => readings),
    enquiry_lines: read.flatMap(({ enquiry_lines: lines }) => lines),
    events: read.map(({ readings: [reading], enquiry_lines: lines }) => eventRecord({
      enquiryId: reading.enquiry_id, at: reading.read_at, actor: 'office', kind: 'enquiryRead', to: lines.length,
    })),
  };
};

/** Every date is counted from `now`, so the panel never looks abandoned. */
export const sampleRecords = (now) => {
  const records = enquiryRecords(now);
  // The sample quotes are priced by the same code as the ones a visitor makes.
  const priced = panelView({ ...records, quotes: [], quote_lines: [], orders: [] }).enquiries;
  const { events, ...past } = pastOrderRecords({
    enquiryOf: (id) => priced.find((enquiry) => enquiry.id === id),
    addressOf: (id) => CUSTOMERS.find((customer) => customer.id === id).address,
    now,
  });
  return {
    ...records,
    ...past,
    events: [...records.events, ...events].map((event, index) => ({ id: index + 1, ...event })),
  };
};

export const samplePanel = (now) => panelView(sampleRecords(now));
