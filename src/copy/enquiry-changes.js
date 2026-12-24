import { storedReadingOf } from '../domain/sample-data.js';
import { recordEvent } from './events.js';
import { insertAll } from './records.js';
import { Refusal } from './refusal.js';

const statusOf = (sql, enquiryId) =>
  sql.exec('SELECT status FROM enquiries WHERE id = ?', enquiryId).toArray()[0]?.status;

export const readEnquiry = (sql, enquiryId) => {
  const status = statusOf(sql, enquiryId);
  const stored = storedReadingOf(enquiryId, Date.now());
  if (!status || !stored) throw new Refusal('badRequest');
  // Reading again would throw away the corrections made since.
  if (status !== 'new') throw new Refusal('alreadyRead');

  insertAll(sql, stored);
  sql.exec("UPDATE enquiries SET status = 'read' WHERE id = ?", enquiryId);
  recordEvent(sql, enquiryId, { actor: 'office', kind: 'enquiryRead', to: stored.enquiry_lines.length });
};

/** `correction` comes from parseCorrection, so its column is one of ours. */
export const correctLine = (sql, lineId, { field, column, stored }) => {
  const [line] = sql.exec(`SELECT enquiry_id, position, ${column} AS saved FROM enquiry_lines WHERE id = ?`, lineId).toArray();
  if (!line) throw new Refusal('badRequest');
  if (statusOf(sql, line.enquiry_id) !== 'read') throw new Refusal('lockedByQuote');
  if (line.saved === stored) return false;

  sql.exec(`UPDATE enquiry_lines SET ${column} = ? WHERE id = ?`, stored, lineId);
  recordEvent(sql, line.enquiry_id, {
    actor: 'office', kind: 'lineCorrected', linePosition: line.position, field, from: line.saved, to: stored,
  });
  return true;
};
