import { DAY_MS, easterOf, isoDay } from '../../domain/calendar.js';

const FIXED = ['01-01', '01-06', '05-01', '05-03', '08-15', '11-01', '11-11', '12-24', '12-25', '12-26'];
// Easter Monday and Corpus Christi. The other movable ones are Sundays.
const DAYS_AFTER_EASTER = [1, 60];

/** A Polish public holiday. */
export const isHoliday = (date) => {
  const day = isoDay(date);
  const easter = easterOf(date.getUTCFullYear());
  return FIXED.includes(day.slice(5)) || DAYS_AFTER_EASTER.some((days) => isoDay(easter + days * DAY_MS) === day);
};
