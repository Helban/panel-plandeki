import { eventRecord } from './history.js';
import { quoteRecords } from './quote.js';

const MINUTE_MS = 60 * 1000;

/**
 * The enquiry whose quote is above the limit, so there is something for the owner to decide from the start. It
 * comes in the afternoon: around holidays several sample days fall on one, and it has to stay the latest news.
 */
export const BIG_ENQUIRY = {
  id: 'rampa', customer_id: 'trzy-osie', subject: 'Osłony rampy', receivedDaysAgo: 2, receivedAtMinutes: 12 * 60 + 20,
};

/** `enquiry` is what the message has been read as, with its price. */
export const waitingQuoteRecords = (enquiry, { number }) => {
  const createdAt = enquiry.receivedAt + 70 * MINUTE_MS;
  return {
    ...quoteRecords(enquiry, { number, createdAt, status: 'waiting' }),
    events: [eventRecord({ enquiryId: enquiry.id, at: createdAt, actor: 'office', kind: 'quoteWaiting', to: number })],
  };
};
