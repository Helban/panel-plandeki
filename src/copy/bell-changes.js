import { bellView } from '../domain/bell.js';
import { loadPanelRecords } from './records.js';
import { currentRole } from './role.js';

/**
 * Remembers that the current role has looked at the latest news. Somebody who has seen only a part of it gets the
 * rest back and asks again: writing every step would let a script go through the news one write at a time.
 */
export const markSeen = (sql, upTo) => {
  const role = currentRole(sql);
  const { seenAt, items } = bellView(loadPanelRecords(sql), role);
  const latest = items[0]?.at ?? seenAt;
  if (latest <= seenAt || upTo < latest) return false;
  sql.exec('UPDATE bells SET seen_at = ? WHERE role = ?', latest, role);
  return true;
};
