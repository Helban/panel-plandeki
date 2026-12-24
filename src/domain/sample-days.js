const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKEND = [0, 6];

/** Midnight UTC of a working day. A weekend is left away from today, so the past stays in the past. */
const workingMidnight = (now, inDays) => {
  const date = new Date(now + inDays * DAY_MS);
  const step = inDays < 0 ? -1 : 1;
  while (WEEKEND.includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate() + step);
  return date.setUTCHours(0, 0, 0, 0);
};

/** A working day as yyyy-mm-dd: nobody installs on a Sunday. */
export const workingDay = (now, inDays) => new Date(workingMidnight(now, inDays)).toISOString().slice(0, 10);

/** A moment on a working day. `minutes` count from midnight UTC, one or two hours behind Poland. */
export const workingTime = (now, inDays, minutes) => workingMidnight(now, inDays) + minutes * 60 * 1000;
