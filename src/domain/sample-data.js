import { CATALOGUE, CATALOGUE_CODES } from './catalogue.js';
import { eventRecord } from './history.js';
import { enquiryViews, panelView } from './panel-view.js';
import { linesFromReading } from './reading.js';
import { BIG_ENQUIRY, waitingQuoteRecords } from './sample-approval.js';
import { NEXT_NUMBER, PAST_ENQUIRIES, pastOrderRecords } from './sample-orders.js';
import { workingTime } from './sample-days.js';
import { SAMPLE_DOCUMENTS } from './sample-documents.js';
import { SAMPLE_MESSAGES } from './sample-messages.js';
import { SAMPLE_READINGS } from './sample-readings.js';

const HOUR_MS = 60 * 60 * 1000;
// Minutes after midnight UTC, inside office hours in Poland.
const RECEIVED_AT_MINUTES = 8 * 60 + 12;
const UNREAD_FOR_MS = 2 * HOUR_MS;
const UNREAD_WITH_DOCUMENT_FOR_MS = 3 * HOUR_MS;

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

const openEnquiries = (now) => [
  {
    id: 'wiata',
    customer_id: 'siedem-sekow',
    subject: 'Plandeki na wiatę',
    status: 'new',
    received_at: now - UNREAD_FOR_MS,
  },
  {
    id: 'oslony-stodoly',
    customer_id: 'siedem-stogow',
    subject: 'Osłony na stodołę (PDF)',
    status: 'new',
    received_at: now - UNREAD_WITH_DOCUMENT_FOR_MS,
  },
  {
    id: 'ogrodek',
    customer_id: 'cztery-parasole',
    subject: 'Osłony ogródka na zimę',
    status: 'read',
    received_at: workingTime(now, -1, RECEIVED_AT_MINUTES + 95),
  },
  {
    id: 'naczepa',
    customer_id: 'trzy-osie',
    subject: 'Plandeka na przyczepę',
    status: 'read',
    received_at: workingTime(now, -3, RECEIVED_AT_MINUTES + 48),
  },
  {
    id: 'slomiane-bele',
    customer_id: 'siedem-stogow',
    subject: 'Przykrycie na bele',
    status: 'read',
    received_at: workingTime(now, -5, RECEIVED_AT_MINUTES + 21),
  },
];

const hasDocument = (enquiryId) => Object.hasOwn(SAMPLE_DOCUMENTS, enquiryId);

/** The records that reading an enquiry adds, or null when there is no stored reading for it. */
export const storedReadingOf = (enquiryId, now) => {
  if (!Object.hasOwn(SAMPLE_READINGS, enquiryId)) return null;
  const { model, raw } = SAMPLE_READINGS[enquiryId];
  return {
    readings: [{ enquiry_id: enquiryId, raw, origin: 'stored', model, problem: null, read_at: now }],
    enquiry_lines: linesFromReading(enquiryId, JSON.parse(raw), CATALOGUE_CODES),
  };
};

/** A copy of a sample nobody has changed needs no new reading. One that was read together with a document is not enough. */
export const storedReadingFor = (message) => {
  const id = Object.keys(SAMPLE_MESSAGES).find((sampleId) => SAMPLE_MESSAGES[sampleId] === message && !hasDocument(sampleId));
  return id ? { raw: SAMPLE_READINGS[id].raw, model: SAMPLE_READINGS[id].model } : null;
};

const quotedEnquiries = (now) => [BIG_ENQUIRY, ...PAST_ENQUIRIES].map((
  { id, customer_id: customerId, subject, receivedDaysAgo, receivedAtMinutes = RECEIVED_AT_MINUTES },
) => ({
  id,
  customer_id: customerId,
  subject,
  status: 'quoted',
  received_at: workingTime(now, -receivedDaysAgo, receivedAtMinutes),
}));

const enquiryRecords = (now) => {
  const enquiries = [...openEnquiries(now), ...quotedEnquiries(now)]
    .map((enquiry) => ({
      ...enquiry,
      body: SAMPLE_MESSAGES[enquiry.id],
      document: hasDocument(enquiry.id) ? 'sample' : 'none',
      address: CUSTOMERS.find(({ id }) => id === enquiry.customer_id).address,
    }));
  const read = enquiries
    .filter((enquiry) => enquiry.status !== 'new')
    .map((enquiry) => storedReadingOf(enquiry.id, enquiry.received_at + HOUR_MS));
  return {
    customers: CUSTOMERS,
    catalogue_items: CATALOGUE.map(({ code, name, unit, priceNet }) => ({ code, name, unit, price_net: priceNet })),
    enquiries,
    readings: read.flatMap(({ readings }) => readings),
    enquiry_lines: read.flatMap(({ enquiry_lines: lines }) => lines),
    events: read.map(({ readings: [reading], enquiry_lines: lines }) => eventRecord({
      enquiryId: reading.enquiry_id, at: reading.read_at, actor: 'office', kind: 'enquiryRead', to: lines.length,
    })),
  };
};

/**
 * What each role has already looked at. The quote waiting for the owner is still news. The office starts with a quiet
 * bell: somebody only looking around has no copy that could remember the news as seen.
 */
const bellRecords = ({ now, waitingSince }) => [
  { role: 'office', seen_at: now },
  { role: 'owner', seen_at: waitingSince - 1 },
  { role: 'crew', seen_at: now },
];

/** Every date is counted from `now`, so the panel never looks abandoned. */
export const sampleRecords = (now) => {
  const records = enquiryRecords(now);
  // The sample quotes are priced by the same code as the ones a visitor makes.
  const priced = enquiryViews({ ...records, quotes: [] });
  const enquiryOf = (id) => priced.find((enquiry) => enquiry.id === id);
  const past = pastOrderRecords({
    enquiryOf,
    addressOf: (id) => CUSTOMERS.find((customer) => customer.id === id).address,
    now,
  });
  const waiting = waitingQuoteRecords(enquiryOf(BIG_ENQUIRY.id), { number: NEXT_NUMBER });
  return {
    ...records,
    quotes: [...past.quotes, ...waiting.quotes],
    quote_lines: [...past.quote_lines, ...waiting.quote_lines],
    orders: past.orders,
    events: [...records.events, ...past.events, ...waiting.events].map((event, index) => ({ id: index + 1, ...event })),
    bells: bellRecords({ now, waitingSince: waiting.quotes[0].created_at }),
  };
};

/** What somebody who has not changed anything yet is looking at. */
export const samplePanel = (now, role = 'office') => panelView(sampleRecords(now), { role, now, startedAt: now });
