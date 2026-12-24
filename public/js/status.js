import { element } from './dom.js';
import texts from './texts/pl.js';

export const quoteStatus = (status) => element('span', { className: `status is-${status}` }, texts.quoteStatuses[status]);

/** An enquiry with a quote says how the quote is doing: that is what the office looks for on the list. */
export const enquiryStatus = ({ status, quote }) =>
  element(
    'span',
    { className: `status is-${quote?.status ?? status}` },
    quote ? `${texts.statuses[status]}, ${texts.quoteOnList[quote.status]}` : texts.statuses[status],
  );
