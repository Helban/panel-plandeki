import { eventRecord } from '../domain/history.js';
import { insertAll } from './records.js';

/** Goes into the same transaction as the change it tells about, so the history cannot miss or invent one. */
export const recordEvent = (sql, enquiryId, event) =>
  insertAll(sql, { events: [eventRecord({ enquiryId, at: Date.now(), ...event })] });
