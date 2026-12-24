const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKEND = [0, 6];
const FIXED_HOLIDAYS = ['01-01', '01-06', '05-01', '05-03', '08-15', '11-01', '11-11', '12-24', '12-25', '12-26'];
// Easter Monday and Corpus Christi. The other movable ones are Sundays.
const DAYS_AFTER_EASTER = [1, 60];

const isoDay = (timestamp) => new Date(timestamp).toISOString().slice(0, 10);

/** Easter Sunday by the Meeus/Jones/Butcher algorithm, as midnight UTC. */
export const easterOf = (year) => {
  const golden = year % 19;
  const century = Math.floor(year / 100);
  const yearOfCentury = year % 100;
  const correction = Math.floor((century - Math.floor((century + 8) / 25) + 1) / 3);
  const moon = (19 * golden + century - Math.floor(century / 4) - correction + 15) % 30;
  const weekday = (32 + 2 * (century % 4) + 2 * Math.floor(yearOfCentury / 4) - moon - (yearOfCentury % 4)) % 7;
  const late = Math.floor((golden + 11 * moon + 22 * weekday) / 451);
  const days = moon + weekday - 7 * late + 114;
  return Date.UTC(year, Math.floor(days / 31) - 1, (days % 31) + 1);
};

/** A Polish public holiday. */
const isHoliday = (date) => {
  const day = isoDay(date);
  const easter = easterOf(date.getUTCFullYear());
  return FIXED_HOLIDAYS.includes(day.slice(5)) || DAYS_AFTER_EASTER.some((days) => isoDay(easter + days * DAY_MS) === day);
};

/** Midnight UTC of a working day. A free day is left away from today, so the past stays in the past. */
const workingMidnight = (now, inDays) => {
  const date = new Date(now + inDays * DAY_MS);
  const step = inDays < 0 ? -1 : 1;
  while (WEEKEND.includes(date.getUTCDay()) || isHoliday(date)) date.setUTCDate(date.getUTCDate() + step);
  return date.setUTCHours(0, 0, 0, 0);
};

/** A working day as yyyy-mm-dd: nobody installs on a Sunday or at Christmas. */
export const workingDay = (now, inDays) => isoDay(workingMidnight(now, inDays));

/** A moment on a working day. `minutes` count from midnight UTC, one or two hours behind Poland. */
export const workingTime = (now, inDays, minutes) => workingMidnight(now, inDays) + minutes * 60 * 1000;
