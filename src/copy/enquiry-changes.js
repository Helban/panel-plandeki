import { isQuantity } from '../domain/corrections.js';
import { emptyLine } from '../domain/reading.js';
import { storedReadingOf } from '../domain/sample-data.js';
import { recordEvent } from './events.js';
import { insertAll } from './records.js';
import { Refusal } from './refusal.js';

const MAX_LINES = 40;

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

const unlockedLine = (sql, lineId) => {
  const [line] = sql.exec('SELECT * FROM enquiry_lines WHERE id = ?', lineId).toArray();
  if (!line) throw new Refusal('badRequest');
  if (statusOf(sql, line.enquiry_id) !== 'read') throw new Refusal('lockedByQuote');
  return line;
};

/** `correction` comes from parseCorrection, so its column is one of ours. */
export const correctLine = (sql, lineId, { field, column, stored }) => {
  const line = unlockedLine(sql, lineId);
  if (line[column] === stored) return false;

  sql.exec(`UPDATE enquiry_lines SET ${column} = ? WHERE id = ?`, stored, lineId);
  recordEvent(sql, line.enquiry_id, {
    actor: 'office', kind: 'lineCorrected', linePosition: line.position, field, from: line[column], to: stored,
  });
  return true;
};

/** An amount in kilograms, or one too big for a line, says nothing about pieces: a person has to give the number again. */
export const matchLine = (sql, lineId, code) => {
  const line = unlockedLine(sql, lineId);
  if (line.catalogue_code === code) return false;
  const quantity = line.quantity_unit === '' && isQuantity(line.quantity) ? line.quantity : null;
  sql.exec("UPDATE enquiry_lines SET catalogue_code = ?, quantity = ?, quantity_unit = '' WHERE id = ?", code, quantity, lineId);
  const { name } = sql.exec('SELECT name FROM catalogue_items WHERE code = ?', code).one();
  recordEvent(sql, line.enquiry_id, { actor: 'office', kind: 'lineMatched', linePosition: line.position, to: name });
  return true;
};

export const removeLine = (sql, lineId) => {
  const line = unlockedLine(sql, lineId);
  sql.exec('DELETE FROM enquiry_lines WHERE id = ?', lineId);
  recordEvent(sql, line.enquiry_id, { actor: 'office', kind: 'lineRemoved', linePosition: line.position, to: line.name });
};

/** Positions are never used twice: the history and the reading both point at a line by its position. */
const nextPosition = (sql, enquiryId) => {
  const { raw } = sql.exec('SELECT raw FROM readings WHERE enquiry_id = ?', enquiryId).one();
  const { last } = sql.exec(
    `SELECT MAX(position) AS last FROM (
      SELECT position FROM enquiry_lines WHERE enquiry_id = ?1
      UNION ALL SELECT line_position FROM events WHERE enquiry_id = ?1
    )`,
    enquiryId,
  ).one();
  return Math.max(last ?? 0, raw ? JSON.parse(raw).items.length : 0) + 1;
};

export const addLine = (sql, enquiryId) => {
  const status = statusOf(sql, enquiryId);
  if (!status) throw new Refusal('badRequest');
  if (status !== 'read') throw new Refusal('lockedByQuote');
  const { count } = sql.exec('SELECT COUNT(*) AS count FROM enquiry_lines WHERE enquiry_id = ?', enquiryId).one();
  if (count >= MAX_LINES) throw new Refusal('tooManyLines');

  const position = nextPosition(sql, enquiryId);
  insertAll(sql, { enquiry_lines: [emptyLine(enquiryId, position)] });
  recordEvent(sql, enquiryId, { actor: 'office', kind: 'lineAdded', linePosition: position });
};
