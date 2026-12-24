import { bellView } from '../domain/bell.js';
import { loadPanelRecords } from './records.js';
import { currentRole } from './role.js';

/**
 * Remembers up to which piece of news the current role has looked. Only the time of a real one is stored,
 * so there are never more writes than news.
 */
export const markSeen = (sql, upTo) => {
  const role = currentRole(sql);
  const { seenAt, items } = bellView(loadPanelRecords(sql), role);
  const latest = Math.max(...items.map(({ at }) => at).filter((at) => at <= upTo));
  if (latest <= seenAt) return false;
  sql.exec('UPDATE bells SET seen_at = ? WHERE role = ?', latest, role);
  return true;
};
