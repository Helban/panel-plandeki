import { customerFrom, isSameCustomer } from '../domain/customers.js';
import { clip, linesFromReading } from '../domain/reading.js';
import { isVariantOf } from '../domain/submissions.js';
import { addLine } from './enquiry-changes.js';
import { recordEvent } from './events.js';
import { insertAll } from './records.js';
import { Refusal } from './refusal.js';

// Enough for anybody who is trying the demo out, and an end to filling a copy with text.
const MAX_OWN_ENQUIRIES = 30;
const SUBJECT_CHARACTERS = 40;

const countOwn = (sql, { own }) => sql.exec('SELECT COUNT(*) AS count FROM enquiries WHERE id LIKE ?', `${own.enquiryId}%`).one().count;

/** Asked before a reading is paid for, too. */
export const hasAllOwnEnquiries = (sql, edition) => countOwn(sql, edition) >= MAX_OWN_ENQUIRIES;

const originalOf = (sql, { message, basedOn }) => {
  const [original] = sql.exec('SELECT * FROM enquiries WHERE id = ?', basedOn).toArray();
  return original && isVariantOf(message, original.body) ? original : null;
};

const beginningOf = (message, { own }) => {
  if (message === '') return own.unnamedSubject;
  const [firstLine] = message.split('\n');
  return firstLine.length > SUBJECT_CHARACTERS ? `${firstLine.slice(0, SUBJECT_CHARACTERS).trim()}…` : firstLine;
};

/** The sender the reading names: one of the customers by e-mail or tax id, or a new one. */
const customerOf = (sql, read, id) => {
  const sender = customerFrom(read, id);
  const known = sql.exec('SELECT * FROM customers').toArray().find((customer) => isSameCustomer(customer, sender));
  if (known) return known;
  insertAll(sql, { customers: [sender] });
  return sender;
};

const headerOf = (sql, submission, { read, number, edition }) => {
  const { copyMark, customerId } = edition.own;
  const original = originalOf(sql, submission);
  if (original) {
    return {
      customer_id: original.customer_id,
      subject: original.subject.endsWith(copyMark) ? original.subject : `${original.subject}${copyMark}`,
      address: clip(read?.address ?? '') || original.address,
    };
  }
  const customer = customerOf(sql, read, `${customerId}${number}`);
  return {
    customer_id: customer.id,
    subject: clip(read?.subject ?? '') || beginningOf(submission.message, edition),
    address: clip(read?.address ?? '') || customer.address,
  };
};

/** A message the visitor pasted or changed, together with what was read from it, or with an empty form. */
export const addEnquiry = (sql, submission, edition) => {
  const { message, reading, document } = submission;
  if (hasAllOwnEnquiries(sql, edition)) throw new Refusal('tooManyEnquiries');
  const number = countOwn(sql, edition) + 1;
  const id = `${edition.own.enquiryId}${number}`;
  const now = Date.now();
  const read = reading.raw ? JSON.parse(reading.raw) : null;
  const lines = read ? linesFromReading(id, read, edition) : [];

  insertAll(sql, {
    enquiries: [{ id, ...headerOf(sql, submission, { read, number, edition }), body: message, document, status: 'read', received_at: now }],
    readings: [{ enquiry_id: id, ...reading, read_at: now }],
    enquiry_lines: lines,
  });
  if (read) recordEvent(sql, id, { kind: 'enquiryRead', to: lines.length });
  else addLine(sql, id, edition);
};
