import { eventRecord } from './history.js';
import { STAGES } from './orders.js';
import { quoteRecords } from './quote.js';
import { workingDay, workingTime } from './sample-days.js';
import { weekOf } from './today.js';

const MINUTE_MS = 60 * 1000;
const ANSWERED_AT_MINUTES = 8 * 60 + 40;
const MOVED_AT_MINUTES = 11 * 60 + 15;
const INSTALLED_AT_MS = 13 * 60 * MINUTE_MS;
const FIRST_NUMBER = 41;
export const NEXT_NUMBER = 45;

/**
 * Tomorrow, or today when the week ends with it, so that the owner's list for this week has something on it. On a
 * weekend and before a holiday there is no working day left, and the list is empty, as it would be in a workshop.
 */
const dayThisWeek = (now, edition) => {
  const today = Date.parse(edition.dayOf(now));
  const next = workingDay(today, 1, edition);
  return next <= weekOf(now, edition).to ? next : workingDay(today, 0, edition);
};

/** Enquiries that have already become orders. Days are counted from the day the copy is made. */
const PAST_ORDERS = [
  { stage: 'done', receivedDaysAgo: 22, dayFrom: (now, edition) => workingDay(now, -5, edition) },
  { stage: 'ready', receivedDaysAgo: 15, dayFrom: (now, edition) => workingDay(now, -2, edition) },
  { stage: 'inSewing', receivedDaysAgo: 12, dayFrom: dayThisWeek },
  { stage: 'toSew', receivedDaysAgo: 8, dayFrom: (now, edition) => workingDay(now, 11, edition) },
];

export const pastEnquiriesOf = ({ samples }) =>
  PAST_ORDERS.map(({ stage, receivedDaysAgo }) => ({ ...samples.ordered[stage], receivedDaysAgo }));

/** One stage a working day after another, and the last one on the day of the installation. */
const stageMoves = ({ stage, day, acceptedAt }, edition) => {
  const moves = [];
  let at = acceptedAt;
  for (let index = 1; index <= STAGES.indexOf(stage); index++) {
    at = STAGES[index] === 'done' ? Date.parse(day) + INSTALLED_AT_MS : workingTime(at, 1, MOVED_AT_MINUTES, edition);
    moves.push({ at, from: STAGES[index - 1], to: STAGES[index] });
  }
  return moves;
};

const eventsOf = (enquiry, { number, day, stage, times }, edition) => {
  const event = (at, actor, kind, change) => eventRecord({ enquiryId: enquiry.id, at, actor, kind, ...change });
  return [
    event(times.prepared, 'office', 'quotePrepared', { to: number }),
    event(times.sent, 'office', 'quoteSent', { to: number }),
    event(times.accepted, 'customer', 'quoteAccepted', { to: number }),
    event(times.planned, 'office', 'daySet', { to: day }),
    ...stageMoves({ stage, day, acceptedAt: times.accepted }, edition)
      .map(({ at, from, to }) => event(at, 'crew', 'stageMoved', { from, to })),
  ];
};

const timesOf = (receivedAt, edition) => {
  const accepted = workingTime(receivedAt, 1, ANSWERED_AT_MINUTES, edition);
  return {
    prepared: receivedAt + 70 * MINUTE_MS,
    sent: receivedAt + 75 * MINUTE_MS,
    accepted,
    planned: accepted + 30 * MINUTE_MS,
  };
};

const orderRecords = (enquiry, { number, order: { stage, dayFrom }, address, now }, edition) => {
  const times = timesOf(enquiry.receivedAt, edition);
  const day = dayFrom(now, edition);
  const { quotes: [quote], quote_lines: lines } = quoteRecords(enquiry, { number, createdAt: times.prepared });
  return {
    quotes: [{ ...quote, status: 'accepted', sent_at: times.sent, answered_at: times.accepted }],
    quote_lines: lines,
    orders: [{ quote_number: number, stage, day, address, created_at: times.accepted }],
    events: eventsOf(enquiry, { number, day, stage, times }, edition),
  };
};

/** `enquiryOf` and `addressOf` look up what the enquiry has been read as and where its customer is. */
export const pastOrderRecords = ({ enquiryOf, addressOf, now }, edition) => {
  const orders = PAST_ORDERS.map((order, index) => {
    const past = edition.samples.ordered[order.stage];
    return orderRecords(enquiryOf(past.id), { number: FIRST_NUMBER + index, order, address: addressOf(past.customer_id), now }, edition);
  });
  const together = (table) => orders.flatMap((records) => records[table]);
  return {
    quotes: together('quotes'),
    quote_lines: together('quote_lines'),
    orders: together('orders'),
    events: together('events'),
  };
};
