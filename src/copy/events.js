import { eventRecord } from '../domain/history.js';
import { insertAll } from './records.js';
import { currentRole } from './role.js';

/**
 * Goes into the same transaction as the change it tells about, so the history cannot miss or invent one.
 * Unless the event names somebody else, it was the role the visitor is playing.
 */
export const recordEvent = (sql, enquiryId, event) =>
  insertAll(sql, { events: [eventRecord({ enquiryId, at: Date.now(), actor: currentRole(sql), ...event })] });
