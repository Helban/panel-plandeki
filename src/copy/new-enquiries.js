import { CATALOGUE_CODES } from '../domain/catalogue.js';
import { customerFrom, isSameCustomer } from '../domain/customers.js';
import { clip, linesFromReading } from '../domain/reading.js';
import { isVariantOf } from '../domain/submissions.js';
import { addLine } from './enquiry-changes.js';
import { recordEvent } from './events.js';
import { insertAll } from './records.js';
import { Refusal } from './refusal.js';

const OWN_ENQUIRY = 'nowe-';
// Enough for anybody who is trying the demo out, and an end to filling a copy with text.
const MAX_OWN_ENQUIRIES = 30;
const SUBJECT_CHARACTERS = 40;
const COPY_MARK = ' (kopia)';
const UNNAMED = 'Zapytanie z pliku PDF';

const countOwn = (sql) => sql.exec('SELECT COUNT(*) AS count FROM enquiries WHERE id LIKE ?', `${OWN_ENQUIRY}%`).one().count;

/** Asked before a reading is paid for, too. */
export const hasAllOwnEnquiries = (sql) => countOwn(sql) >= MAX_OWN_ENQUIRIES;

const originalOf = (sql, { message, basedOn }) => {
  const [original] = sql.exec('SELECT * FROM enquiries WHERE id = ?', basedOn).toArray();
  return original && isVariantOf(message, original.body) ? original : null;
};

const beginningOf = (message) => {
  if (message === '') return UNNAMED;
  const [firstLine] = message.split('\n');
  return firstLine.length > SUBJECT_CHARACTERS ? `${firstLine.slice(0, SUBJECT_CHARACTERS).trim()}…` : firstLine;
};

/** The sender the reading names: one of the customers by e-mail or tax id, or a new one. */
const customerOf = (sql, read, number) => {
  const sender = customerFrom(read, `klient-${number}`);
  const known = sql.exec('SELECT * FROM customers').toArray().find((customer) => isSameCustomer(customer, sender));
  if (known) return known;
  insertAll(sql, { customers: [sender] });
  return sender;
};

const headerOf = (sql, submission, { read, number }) => {
  const original = originalOf(sql, submission);
  if (original) {
    return {
      customer_id: original.customer_id,
      subject: original.subject.endsWith(COPY_MARK) ? original.subject : `${original.subject}${COPY_MARK}`,
      address: clip(read?.address ?? '') || original.address,
    };
  }
  const customer = customerOf(sql, read, number);
  return {
    customer_id: customer.id,
    subject: clip(read?.subject ?? '') || beginningOf(submission.message),
    address: clip(read?.address ?? '') || customer.address,
  };
};

/** A message the visitor pasted or changed, together with what was read from it, or with an empty form. */
export const addEnquiry = (sql, submission) => {
  const { message, reading, document } = submission;
  if (hasAllOwnEnquiries(sql)) throw new Refusal('tooManyEnquiries');
  const number = countOwn(sql) + 1;
  const id = `${OWN_ENQUIRY}${number}`;
  const now = Date.now();
  const read = reading.raw ? JSON.parse(reading.raw) : null;
  const lines = read ? linesFromReading(id, read, CATALOGUE_CODES) : [];

  insertAll(sql, {
    enquiries: [{ id, ...headerOf(sql, submission, { read, number }), body: message, document, status: 'read', received_at: now }],
    readings: [{ enquiry_id: id, ...reading, read_at: now }],
    enquiry_lines: lines,
  });
  if (read) recordEvent(sql, id, { kind: 'enquiryRead', to: lines.length });
  else addLine(sql, id);
};
