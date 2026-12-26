import { DAY_MS, isoDay } from './calendar.js';

const WEEKEND = [0, 6];

/** Midnight UTC of a working day. A free day is left away from today, so the past stays in the past. */
const workingMidnight = (now, inDays, { isHoliday }) => {
  const date = new Date(now + inDays * DAY_MS);
  const step = inDays < 0 ? -1 : 1;
  while (WEEKEND.includes(date.getUTCDay()) || isHoliday(date)) date.setUTCDate(date.getUTCDate() + step);
  return date.setUTCHours(0, 0, 0, 0);
};

/** A working day as yyyy-mm-dd: nobody installs on a Sunday or at Christmas. */
export const workingDay = (now, inDays, edition) => isoDay(workingMidnight(now, inDays, edition));

/** A moment on a working day. `minutes` count from midnight UTC, which the time zones here are up to two hours ahead of. */
export const workingTime = (now, inDays, minutes, edition) => workingMidnight(now, inDays, edition) + minutes * 60 * 1000;
