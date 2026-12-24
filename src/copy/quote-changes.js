import { panelView } from '../domain/panel-view.js';
import { quoteRecords } from '../domain/quote.js';
import { recordEvent } from './events.js';
import { insertAll, loadPanelRecords } from './records.js';
import { Refusal } from './refusal.js';

const setEnquiryStatus = (sql, enquiryId, status) =>
  sql.exec('UPDATE enquiries SET status = ? WHERE id = ?', status, enquiryId);

const quoteWithStatus = (sql, number, statuses) => {
  const [quote] = sql.exec('SELECT * FROM quotes WHERE number = ?', number).toArray();
  if (!quote) throw new Refusal('badRequest');
  if (!statuses.includes(quote.status)) throw new Refusal('quoteMovedOn');
  return quote;
};

/** Copies the lines and their prices, and locks the enquiry they came from. */
export const prepareQuote = (sql, enquiryId) => {
  const enquiry = panelView(loadPanelRecords(sql)).enquiries.find(({ id }) => id === enquiryId);
  if (!enquiry) throw new Refusal('badRequest');
  if (enquiry.status === 'quoted') throw new Refusal('lockedByQuote');
  if (!enquiry.total) throw new Refusal('notPriced');

  const { last } = sql.exec('SELECT COALESCE(MAX(number), 0) AS last FROM quotes').one();
  const number = last + 1;
  insertAll(sql, quoteRecords(enquiry, { number, createdAt: Date.now() }));
  setEnquiryStatus(sql, enquiryId, 'quoted');
  recordEvent(sql, enquiryId, { actor: 'office', kind: 'quotePrepared', to: number });
};

export const sendQuote = (sql, number, linkSecret) => {
  const quote = quoteWithStatus(sql, number, ['draft']);
  sql.exec("UPDATE quotes SET status = 'sent', link_secret = ?, sent_at = ? WHERE number = ?", linkSecret, Date.now(), number);
  recordEvent(sql, quote.enquiry_id, { actor: 'office', kind: 'quoteSent', to: number });
};

const deleteQuote = (sql, number) => {
  sql.exec('DELETE FROM quote_lines WHERE quote_number = ?', number);
  sql.exec('DELETE FROM quotes WHERE number = ?', number);
};

/**
 * The enquiry can be corrected and priced again. A draft nobody has seen just disappears; a quote the
 * customer has seen stays on record, and its link dies.
 */
export const withdrawQuote = (sql, number) => {
  const quote = quoteWithStatus(sql, number, ['draft', 'sent']);
  if (quote.status === 'draft') deleteQuote(sql, number);
  else sql.exec("UPDATE quotes SET status = 'withdrawn', link_secret = NULL WHERE number = ?", number);
  setEnquiryStatus(sql, quote.enquiry_id, 'read');
  recordEvent(sql, quote.enquiry_id, {
    actor: 'office', kind: quote.status === 'draft' ? 'draftDeleted' : 'quoteWithdrawn', to: number,
  });
};

const createOrder = (sql, { number, enquiry_id: enquiryId }) => {
  const { address } = sql.exec(
    'SELECT address FROM customers WHERE id = (SELECT customer_id FROM enquiries WHERE id = ?)',
    enquiryId,
  ).one();
  insertAll(sql, { orders: [{ quote_number: number, stage: 'toSew', day: '', address, created_at: Date.now() }] });
};

/** Drafts and withdrawn quotes have no secret, so no link can lead to them. */
export const numberBehindLink = (sql, linkSecret) =>
  sql.exec('SELECT number FROM quotes WHERE link_secret = ?', linkSecret).toArray()[0]?.number ?? null;

/**
 * The customer's answer, `accepted` or `rejected`. The first one counts: the same answer again changes
 * nothing, a different one is refused.
 */
export const answerQuote = (sql, number, answer) => {
  const quote = quoteWithStatus(sql, number, ['sent', 'accepted', 'rejected']);
  if (quote.status === answer) return false;
  if (quote.status !== 'sent') throw new Refusal('alreadyAnswered');

  sql.exec('UPDATE quotes SET status = ?, answered_at = ? WHERE number = ?', answer, Date.now(), number);
  if (answer === 'accepted') createOrder(sql, quote);
  else setEnquiryStatus(sql, quote.enquiry_id, 'read');
  recordEvent(sql, quote.enquiry_id, {
    actor: 'customer', kind: answer === 'accepted' ? 'quoteAccepted' : 'quoteRejected', to: number,
  });
  return true;
};
