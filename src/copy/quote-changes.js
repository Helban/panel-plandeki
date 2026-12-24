import { panelView } from '../domain/panel-view.js';
import { quoteRecords } from '../domain/quote.js';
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
  insertAll(sql, quoteRecords(enquiry, { number: last + 1, createdAt: Date.now() }));
  setEnquiryStatus(sql, enquiryId, 'quoted');
};

export const sendQuote = (sql, number, linkSecret) => {
  quoteWithStatus(sql, number, ['draft']);
  sql.exec("UPDATE quotes SET status = 'sent', link_secret = ?, sent_at = ? WHERE number = ?", linkSecret, Date.now(), number);
};

/** The link dies with the quote, and the enquiry can be corrected and priced again. */
export const withdrawQuote = (sql, number) => {
  const quote = quoteWithStatus(sql, number, ['draft', 'sent']);
  sql.exec("UPDATE quotes SET status = 'withdrawn', link_secret = NULL WHERE number = ?", number);
  setEnquiryStatus(sql, quote.enquiry_id, 'read');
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
  if (quote.status === answer) return;
  if (quote.status !== 'sent') throw new Refusal('alreadyAnswered');

  const now = Date.now();
  sql.exec('UPDATE quotes SET status = ?, answered_at = ? WHERE number = ?', answer, now, number);
  if (answer === 'accepted') insertAll(sql, { orders: [{ quote_number: number, stage: 'toSew', created_at: now }] });
  else setEnquiryStatus(sql, quote.enquiry_id, 'read');
};
