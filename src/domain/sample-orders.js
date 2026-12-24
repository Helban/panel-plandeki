import { eventRecord } from './history.js';
import { STAGES } from './orders.js';
import { quoteRecords } from './quote.js';
import { workingDay, workingTime } from './sample-days.js';

const MINUTE_MS = 60 * 1000;
const ANSWERED_AT_MINUTES = 8 * 60 + 40;
const MOVED_AT_MINUTES = 11 * 60 + 15;
const INSTALLED_AT_MS = 13 * 60 * MINUTE_MS;
const FIRST_NUMBER = 41;

/** Enquiries that have already become orders. Days are counted from the day the copy is made. */
export const PAST_ENQUIRIES = [
  {
    id: 'pryzma',
    customer_id: 'siedem-stogow',
    subject: 'Plandeka na pryzmę',
    body: 'Dzień dobry, prosimy o jedną plandekę 12 x 8 m, czarną, oczka co metr. Potrzebujemy też kogoś do '
      + 'założenia.',
    receivedDaysAgo: 22,
    order: { stage: 'done', inDays: -5 },
  },
  {
    id: 'burty',
    customer_id: 'trzy-osie',
    subject: 'Plandeka na burty',
    body: 'Zamawiam 1 plandekę 8 m na 2,6 m, czerwona, oczka co 40 cm. Odbierze kierowca.',
    receivedDaysAgo: 15,
    order: { stage: 'ready', inDays: -2 },
  },
  {
    id: 'brama-hali',
    customer_id: 'siedem-sekow',
    subject: 'Zasłony do hali',
    body: 'Dzień dobry, do hali potrzebne są 3 zasłony 4 x 4 m, niebieskie, oczka co 50 cm. Montaż po Waszej '
      + 'stronie.',
    receivedDaysAgo: 12,
    order: { stage: 'inSewing', inDays: 3 },
  },
  {
    id: 'taras',
    customer_id: 'cztery-parasole',
    subject: 'Osłony na taras',
    body: 'Hej, tym razem taras: 2 sztuki 5 x 2,5 m, beżowe, oczka co 50 cm. Prosimy z montażem.',
    receivedDaysAgo: 8,
    order: { stage: 'toSew', inDays: 11 },
  },
];

/** One stage a working day after another, and the last one on the day of the installation. */
const stageMoves = ({ stage, day, acceptedAt }) => {
  const moves = [];
  let at = acceptedAt;
  for (let index = 1; index <= STAGES.indexOf(stage); index++) {
    at = STAGES[index] === 'done' ? Date.parse(day) + INSTALLED_AT_MS : workingTime(at, 1, MOVED_AT_MINUTES);
    moves.push({ at, from: STAGES[index - 1], to: STAGES[index] });
  }
  return moves;
};

const eventsOf = (enquiry, { number, day, stage, times }) => {
  const event = (at, actor, kind, change) => eventRecord({ enquiryId: enquiry.id, at, actor, kind, ...change });
  return [
    event(times.prepared, 'office', 'quotePrepared', { to: number }),
    event(times.sent, 'office', 'quoteSent', { to: number }),
    event(times.accepted, 'customer', 'quoteAccepted', { to: number }),
    event(times.planned, 'office', 'daySet', { to: day }),
    ...stageMoves({ stage, day, acceptedAt: times.accepted })
      .map(({ at, from, to }) => event(at, 'office', 'stageMoved', { from, to })),
  ];
};

const timesOf = (receivedAt) => {
  const accepted = workingTime(receivedAt, 1, ANSWERED_AT_MINUTES);
  return {
    prepared: receivedAt + 70 * MINUTE_MS,
    sent: receivedAt + 75 * MINUTE_MS,
    accepted,
    planned: accepted + 30 * MINUTE_MS,
  };
};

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
