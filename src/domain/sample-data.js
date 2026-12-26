import { eventRecord } from './history.js';
import { enquiryViews, panelView } from './panel-view.js';
import { linesFromReading } from './reading.js';
import { bigEnquiryOf, waitingQuoteRecords } from './sample-approval.js';
import { workingTime } from './sample-days.js';
import { NEXT_NUMBER, pastEnquiriesOf, pastOrderRecords } from './sample-orders.js';

const HOUR_MS = 60 * 60 * 1000;
// Minutes after midnight UTC, inside office hours in every country the panel speaks the language of.
const RECEIVED_AT_MINUTES = 8 * 60 + 12;
const UNREAD_FOR_MS = 2 * HOUR_MS;
const UNREAD_WITH_DOCUMENT_FOR_MS = 3 * HOUR_MS;
const READ = [
  { inDays: -1, minutes: RECEIVED_AT_MINUTES + 95 },
  { inDays: -3, minutes: RECEIVED_AT_MINUTES + 48 },
  { inDays: -5, minutes: RECEIVED_AT_MINUTES + 21 },
];

const openEnquiries = (now, edition) => {
  const { unread, unreadWithDocument, read } = edition.samples;
  return [
    { ...unread, status: 'new', received_at: now - UNREAD_FOR_MS },
    { ...unreadWithDocument, status: 'new', received_at: now - UNREAD_WITH_DOCUMENT_FOR_MS },
    ...read.map((enquiry, index) => ({ ...enquiry, status: 'read', received_at: workingTime(now, READ[index].inDays, READ[index].minutes, edition) })),
  ];
};

const hasDocument = (enquiryId, { samples }) => Object.hasOwn(samples.documents, enquiryId);

/** The records that reading an enquiry adds, or null when there is no stored reading for it. */
export const storedReadingOf = (enquiryId, now, edition) => {
  const { readings } = edition.samples;
  if (!Object.hasOwn(readings, enquiryId)) return null;
  const { model, raw } = readings[enquiryId];
  return {
    readings: [{ enquiry_id: enquiryId, raw, origin: 'stored', model, problem: null, read_at: now }],
    enquiry_lines: linesFromReading(enquiryId, JSON.parse(raw), edition),
  };
};

/** A copy of a sample nobody has changed needs no new reading. One that was read together with a document is not enough. */
export const storedReadingFor = (message, edition) => {
  const { messages, readings } = edition.samples;
  const id = Object.keys(messages).find((sampleId) => messages[sampleId] === message && !hasDocument(sampleId, edition));
  return id ? { raw: readings[id].raw, model: readings[id].model } : null;
};

const quotedEnquiries = (now, edition) => [bigEnquiryOf(edition), ...pastEnquiriesOf(edition)].map((
  { receivedDaysAgo, receivedAtMinutes = RECEIVED_AT_MINUTES, ...enquiry },
) => ({ ...enquiry, status: 'quoted', received_at: workingTime(now, -receivedDaysAgo, receivedAtMinutes, edition) }));

const addressOf = (customerId, { samples }) => samples.customers.find(({ id }) => id === customerId).address;

const enquiryRecords = (now, edition) => {
  const { customers, messages } = edition.samples;
  const enquiries = [...openEnquiries(now, edition), ...quotedEnquiries(now, edition)]
    .map((enquiry) => ({
      ...enquiry,
      body: messages[enquiry.id],
      document: hasDocument(enquiry.id, edition) ? 'sample' : 'none',
      address: addressOf(enquiry.customer_id, edition),
    }));
  const read = enquiries
    .filter((enquiry) => enquiry.status !== 'new')
    .map((enquiry) => storedReadingOf(enquiry.id, enquiry.received_at + HOUR_MS, edition));
  return {
    customers,
    catalogue_items: edition.catalogue.map(({ code, name, unit, priceNet }) => ({ code, name, unit, price_net: priceNet })),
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
export const sampleRecords = (now, edition) => {
  const records = enquiryRecords(now, edition);
  // The sample quotes are priced by the same code as the ones a visitor makes.
  const priced = enquiryViews({ ...records, quotes: [] }, edition);
  const enquiryOf = (id) => priced.find((enquiry) => enquiry.id === id);
  const past = pastOrderRecords({ enquiryOf, addressOf: (id) => addressOf(id, edition), now }, edition);
  const waiting = waitingQuoteRecords(enquiryOf(bigEnquiryOf(edition).id), { number: NEXT_NUMBER });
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
export const samplePanel = (now, edition, role = 'office') =>
  panelView(sampleRecords(now, edition), { role, now, startedAt: now, edition });
