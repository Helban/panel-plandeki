import { DAY_MS, easterOf, isoDay } from '../../domain/calendar.js';

const MONDAY = 1;
const TUESDAY = 2;
const FIXED = ['01-01', '12-25', '12-26'];
// Good Friday and Easter Monday.
const DAYS_FROM_EASTER = [-2, 1];
// A bank holiday that falls on a weekend moves to the first working day after it.
const AFTER_NEW_YEAR = ['01-02', '01-03'];
const AFTER_BOXING_DAY = ['12-27', '12-28'];

const isMovedHere = (day, weekday) =>
  (AFTER_NEW_YEAR.includes(day) && weekday === MONDAY) || (AFTER_BOXING_DAY.includes(day) && [MONDAY, TUESDAY].includes(weekday));

/** The first and the last Monday of May and the last one of August. */
const isMondayOff = (date) => {
  if (date.getUTCDay() !== MONDAY) return false;
  const isLast = new Date(date.getTime() + 7 * DAY_MS).getUTCMonth() !== date.getUTCMonth();
  const month = date.getUTCMonth() + 1;
  return (month === 5 && (date.getUTCDate() <= 7 || isLast)) || (month === 8 && isLast);
};

/** A bank holiday in England and Wales, but for the ones announced for a single year. */
export const isHoliday = (date) => {
  const day = isoDay(date);
  const easter = easterOf(date.getUTCFullYear());
  return FIXED.includes(day.slice(5))
    || isMovedHere(day.slice(5), date.getUTCDay())
    || isMondayOff(date)
    || DAYS_FROM_EASTER.some((days) => isoDay(easter + days * DAY_MS) === day);
};
