export const DAY_MS = 24 * 60 * 60 * 1000;

/** The day of a moment by the clock of Greenwich, as yyyy-mm-dd. */
export const isoDay = (moment) => new Date(moment).toISOString().slice(0, 10);

/** Returns what tells the day in one time zone, as yyyy-mm-dd, whatever clock the Worker or the browser goes by. */
export const daysIn = (timeZone) => {
  const format = new Intl.DateTimeFormat('sv-SE', { timeZone });
  return (now) => format.format(now);
};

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
