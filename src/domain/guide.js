const FIRST_ENQUIRY = 'wiata';
const ON_THE_WAY = /^(enquiryRead|line|quote|draft)/;

/** The enquiry the visitor is taking through the panel: the last one they did something with, or the first sample. */
const enquiryOnTheWay = (events, enquiries) => {
  const last = events.findLast(({ kind }) => ON_THE_WAY.test(kind));
  return enquiries.find(({ id }) => id === (last?.enquiry_id ?? FIRST_ENQUIRY));
};

/**
 * How far the visitor has come on the way from the message to the order. Read from what they have done since the copy
 * was made, so it survives a refresh and does not count the history of the sample data.
 */
export const guideView = ({ events, quotes, orders }, { enquiries, startedAt }) => {
  const own = events.filter(({ happened_at: at }) => at >= startedAt).toSorted((a, b) => a.id - b.id);
  const { id, status, total } = enquiryOnTheWay(own, enquiries);
  const accepted = own.findLast(({ kind }) => kind === 'quoteAccepted');
  const done = {
    read: status !== 'new',
    fill: total !== null,
    accept: accepted !== undefined,
    crew: own.some(({ kind, actor }) => kind === 'stageMoved' && actor === 'crew'),
  };
  const isOrdered = (number) => orders.some((order) => order.quote_number === number);
  const number = accepted && quotes.find((quote) => quote.number === accepted.new_value && isOrdered(quote.number))?.number;
  return { done: Object.keys(done).filter((step) => done[step]), enquiryId: id, orderNumber: number ?? null };
};
