import { eventRecord } from './history.js';
import { STAGES } from './orders.js';
import { quoteRecords } from './quote.js';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const INSTALLED_AT_MS = 13 * 60 * MINUTE_MS;
const SUNDAY = 0;
const SATURDAY = 6;
const FIRST_NUMBER = 41;

/** Enquiries that have already become orders. Days are counted from the day the copy is made. */
export const PAST_ENQUIRIES = [
  {
    id: 'pryzma',
    customer_id: 'siedem-stogow',
    subject: 'Plandeka na pryzmę',
    body: 'Dzień dobry, prosimy o jedną plandekę 12 x 8 m, czarną, oczka co metr. Potrzebujemy też kogoś do '
      + 'założenia.',
    receivedDaysAgo: 19,
    order: { stage: 'done', inDays: -5 },
  },
  {
    id: 'burty',
    customer_id: 'trzy-osie',
    subject: 'Plandeka na burty',
    body: 'Zamawiam 1 plandekę 8 m na 2,6 m, czerwona, oczka co 40 cm. Odbierze kierowca.',
    receivedDaysAgo: 12,
    order: { stage: 'ready', inDays: -2 },
  },
  {
    id: 'brama-hali',
    customer_id: 'siedem-sekow',
    subject: 'Zasłony do hali',
    body: 'Dzień dobry, do hali potrzebne są 3 zasłony 4 x 4 m, niebieskie, oczka co 50 cm. Montaż po Waszej '
      + 'stronie.',
    receivedDaysAgo: 9,
    order: { stage: 'inSewing', inDays: 3 },
  },
  {
    id: 'taras',
    customer_id: 'cztery-parasole',
    subject: 'Osłony na taras',
    body: 'Hej, tym razem taras: 2 sztuki 5 x 2,5 m, beżowe, oczka co 50 cm. Prosimy z montażem.',
    receivedDaysAgo: 4,
    order: { stage: 'toSew', inDays: 11 },
  },
];

/** A working day as yyyy-mm-dd, because nobody installs on a Sunday. A weekend is left away from today. */
const workingDay = (now, inDays) => {
  const date = new Date(now + inDays * DAY_MS);
  while ([SATURDAY, SUNDAY].includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate() + Math.sign(inDays));
  return date.toISOString().slice(0, 10);
};

const eventsOf = (enquiry, { number, day, stage, times }) => {
  const event = (at, actor, kind, change) => eventRecord({ enquiryId: enquiry.id, at, actor, kind, ...change });
  const moves = STAGES.slice(1, STAGES.indexOf(stage) + 1);
  const movedAt = (to, index) =>
    (to === 'done' ? Date.parse(day) + INSTALLED_AT_MS : times.planned + (index + 1) * DAY_MS);
  return [
    event(times.prepared, 'office', 'quotePrepared', { to: number }),
    event(times.sent, 'office', 'quoteSent', { to: number }),
    event(times.accepted, 'customer', 'quoteAccepted', { to: number }),
    event(times.planned, 'office', 'daySet', { to: day }),
    ...moves.map((to, index) =>
      event(movedAt(to, index), 'office', 'stageMoved', { from: STAGES[index], to })),
  ];
};

const timesOf = (receivedAt) => ({
  prepared: receivedAt + 70 * MINUTE_MS,
  sent: receivedAt + 75 * MINUTE_MS,
  accepted: receivedAt + DAY_MS,
  planned: receivedAt + DAY_MS + 30 * MINUTE_MS,
});

const orderRecords = (enquiry, { number, order: { stage, inDays }, address, now }) => {
  const times = timesOf(enquiry.receivedAt);
  const day = workingDay(now, inDays);
  const { quotes: [quote], quote_lines: lines } = quoteRecords(enquiry, { number, createdAt: times.prepared });
  return {
    quotes: [{ ...quote, status: 'accepted', sent_at: times.sent, answered_at: times.accepted }],
    quote_lines: lines,
    orders: [{ quote_number: number, stage, day, address, created_at: times.accepted }],
    events: eventsOf(enquiry, { number, day, stage, times }),
  };
};

/** `enquiryOf` and `addressOf` look up what the enquiry has been read as and where its customer is. */
export const pastOrderRecords = ({ enquiryOf, addressOf, now }) => {
  const orders = PAST_ENQUIRIES.map((past, index) => orderRecords(enquiryOf(past.id), {
    number: FIRST_NUMBER + index,
    order: past.order,
    address: addressOf(past.customer_id),
    now,
  }));
  const together = (table) => orders.flatMap((records) => records[table]);
  return {
    quotes: together('quotes'),
    quote_lines: together('quote_lines'),
    orders: together('orders'),
    events: together('events'),
  };
};
