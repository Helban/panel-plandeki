const ON_THE_WAY = /^(enquiryRead|line|quote|draft)/;

/** A message without anything we sell never gets a price, so nobody can be led through the panel with it. */
const canGetPrice = ({ status, lines }) => status === 'new' || lines.some(({ item }) => item);

/** The enquiry the visitor is taking through the panel: the last one they did something with, or the first sample. */
const enquiryOnTheWay = (events, enquiries, firstId) => {
  const worked = events.filter(({ kind }) => ON_THE_WAY.test(kind)).map((event) => event.enquiry_id).toReversed();
  return [...worked, firstId].map((id) => enquiries.find((enquiry) => enquiry.id === id)).find(canGetPrice);
};

/**
 * How far the visitor has come on the way from the message to the order. Read from what they have done since the copy
 * was made, so it survives a refresh and does not count the history of the sample data.
 */
export const guideView = ({ events, orders }, { enquiries, startedAt, edition: { samples } }) => {
  const own = events.filter(({ happened_at: at }) => at >= startedAt).toSorted((a, b) => a.id - b.id);
  const { id, status, total, quote } = enquiryOnTheWay(own, enquiries, samples.unread.id) ?? enquiries.find((enquiry) => enquiry.id === samples.unread.id);
  const accepted = own.findLast(({ kind }) => kind === 'quoteAccepted')?.new_value;
  return {
    // The page has sentences of its own about these two.
    samples: { sample: samples.unread.id, document: samples.unreadWithDocument.id },
    enquiry: { id, isRead: status !== 'new', isComplete: total !== null, quote },
    orderNumber: orders.find((order) => order.quote_number === accepted)?.quote_number ?? null,
    hasCrewMoved: own.some(({ kind, actor }) => kind === 'stageMoved' && actor === 'crew'),
  };
};
