import { enquiryViews } from '../domain/panel-view.js';
import { may } from '../domain/roles.js';
import { needsApproval, quoteRecords } from '../domain/quote.js';
import { recordEvent } from './events.js';
import { insertAll, loadPanelRecords } from './records.js';
import { Refusal } from './refusal.js';
import { currentRole } from './role.js';

const setEnquiryStatus = (sql, enquiryId, status) =>
  sql.exec('UPDATE enquiries SET status = ? WHERE id = ?', status, enquiryId);

const quoteWithStatus = (sql, number, statuses) => {
  const [quote] = sql.exec('SELECT * FROM quotes WHERE number = ?', number).toArray();
  if (!quote) throw new Refusal('badRequest');
  if (!statuses.includes(quote.status)) throw new Refusal('quoteMovedOn');
  return quote;
};

/** A big quote waits for the owner, unless it is the owner who prepares it. */
const approvalOf = (sql, total, { now, edition }) => {
  if (!needsApproval(total, edition)) return { status: 'draft', approvedAt: null };
  return may(currentRole(sql), 'approveQuotes') ? { status: 'draft', approvedAt: now } : { status: 'waiting', approvedAt: null };
};

/** A number is never used twice, not even one of a deleted draft: the news and the history still name it. */
const nextNumber = (sql) =>
  sql.exec("SELECT MAX(new_value) AS last FROM events WHERE kind IN ('quotePrepared', 'quoteWaiting')").one().last + 1;

/** Copies the lines and their prices, and locks the enquiry they came from. */
export const prepareQuote = (sql, enquiryId, edition) => {
  const enquiry = enquiryViews(loadPanelRecords(sql), edition).find(({ id }) => id === enquiryId);
  if (!enquiry) throw new Refusal('badRequest');
  if (enquiry.status === 'quoted') throw new Refusal('lockedByQuote');
  if (!enquiry.total) throw new Refusal('notPriced');

  const number = nextNumber(sql);
  const now = Date.now();
  const { status, approvedAt } = approvalOf(sql, enquiry.total, { now, edition });
  insertAll(sql, quoteRecords(enquiry, { number, createdAt: now, status, approvedAt }));
  setEnquiryStatus(sql, enquiryId, 'quoted');
  recordEvent(sql, enquiryId, { kind: status === 'waiting' ? 'quoteWaiting' : 'quotePrepared', to: number });
};

/** The owner's consent: from now on the quote is an ordinary draft that the office can send. */
export const approveQuote = (sql, number) => {
  const quote = quoteWithStatus(sql, number, ['waiting']);
  sql.exec("UPDATE quotes SET status = 'draft', approved_at = ? WHERE number = ?", Date.now(), number);
  recordEvent(sql, quote.enquiry_id, { kind: 'quoteApproved', to: number });
};

export const sendQuote = (sql, number, linkSecret) => {
  const quote = quoteWithStatus(sql, number, ['draft', 'waiting']);
  if (quote.status === 'waiting') throw new Refusal('needsApproval');
  sql.exec("UPDATE quotes SET status = 'sent', link_secret = ?, sent_at = ? WHERE number = ?", linkSecret, Date.now(), number);
  recordEvent(sql, quote.enquiry_id, { kind: 'quoteSent', to: number });
};

const deleteQuote = (sql, number) => {
  sql.exec('DELETE FROM quote_lines WHERE quote_number = ?', number);
  sql.exec('DELETE FROM quotes WHERE number = ?', number);
};

const takenBack = (sql, { status }) => {
  if (status === 'sent') return 'quoteWithdrawn';
  // The office changing its mind is no news. The owner sending a quote back is an answer the office waits for.
  return status === 'waiting' && may(currentRole(sql), 'approveQuotes') ? 'quoteReturned' : 'draftDeleted';
};

/**
 * The enquiry can be corrected and priced again. A draft nobody has seen just disappears; a quote the
 * customer has seen stays on record, and its link dies.
 */
export const withdrawQuote = (sql, number) => {
  const quote = quoteWithStatus(sql, number, ['draft', 'waiting', 'sent']);
  if (quote.status === 'sent') sql.exec("UPDATE quotes SET status = 'withdrawn', link_secret = NULL WHERE number = ?", number);
  else deleteQuote(sql, number);
  setEnquiryStatus(sql, quote.enquiry_id, 'read');
  recordEvent(sql, quote.enquiry_id, { kind: takenBack(sql, quote), to: number });
};

const createOrder = (sql, { number, enquiry_id: enquiryId }) => {
  const { address } = sql.exec(
    'SELECT address FROM enquiries WHERE id = ?',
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
