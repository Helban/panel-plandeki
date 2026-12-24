const MAX_ITEMS = 30;

/** What each role wants to hear about, when somebody else did it. */
const NEWS = {
  office: ['quoteApproved', 'quoteReturned', 'quoteAccepted', 'quoteRejected', 'stageMoved'],
  owner: ['quoteWaiting', 'quoteAccepted', 'quoteRejected', 'stageMoved'],
  crew: ['quoteAccepted', 'daySet', 'stageMoved'],
};

/** A message nobody has read yet is news for the office. Once it is read, the list of enquiries tells the rest. */
const unreadMail = ({ enquiries }, role) =>
  (role === 'office' ? enquiries.filter(({ status }) => status === 'new') : [])
    .map(({ id, received_at: at }) => ({ at, actor: 'customer', kind: 'enquiryReceived', enquiryId: id }));

/** A quote that has been decided about or taken back waits for nobody, so it leaves the owner's bell. */
const isStillTrue = ({ kind, new_value: number }, quotes) =>
  kind !== 'quoteWaiting' || quotes.some((quote) => quote.number === number && quote.status === 'waiting');

const newsFor = ({ events, quotes }, role) =>
  events
    .filter((event) => event.actor !== role && NEWS[role].includes(event.kind) && isStillTrue(event, quotes))
    .toSorted((a, b) => b.id - a.id)
    .map((event) => ({
      at: event.happened_at,
      actor: event.actor,
      kind: event.kind,
      enquiryId: event.enquiry_id,
      from: event.old_value,
      to: event.new_value,
    }));

/** `quoteNumber` and `orderNumber` say what there still is to open: a draft sent back has been deleted. */
const withPlaces = ({ enquiries, quotes, orders }) => ({ enquiryId, ...news }) => {
  const numbers = quotes.filter((quote) => quote.enquiry_id === enquiryId).map(({ number }) => number);
  return {
    ...news,
    enquiry: { id: enquiryId, subject: enquiries.find(({ id }) => id === enquiryId).subject },
    quoteNumber: numbers.includes(news.to) ? news.to : null,
    orderNumber: orders.find((order) => numbers.includes(order.quote_number))?.quote_number ?? null,
  };
};

/** The news of one role, the latest first, and how many of them came since that role last looked. */
export const bellView = (records, role) => {
  const { seen_at: seenAt } = records.bells.find((bell) => bell.role === role);
  const items = [...unreadMail(records, role), ...newsFor(records, role)]
    .toSorted((a, b) => b.at - a.at)
    .slice(0, MAX_ITEMS)
    .map(withPlaces(records));
  return { seenAt, unread: items.filter(({ at }) => at > seenAt).length, items };
};
