import texts from './texts.js';

const { locale, currency, timeZone, typedMetres } = texts.numbers;
const MILLIMETRES_IN_METRE = 1000;
const SMALL_COINS = 100;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
// The Worker refuses anything above these too, see src/domain/corrections.js.
const MAX_SIDE_MM = 1_000_000;
const MAX_QUANTITY = 10_000;

// Without "always" Polish keeps four-digit amounts together: 4755,00 next to 12 755,00.
const moneyFormat = new Intl.NumberFormat(locale, { style: 'currency', currency, useGrouping: 'always' });
// Four digits stay together in every language, because a size in a field is typed and read back without a separator.
const decimalFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 3, useGrouping: 'min2' });
const momentFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
// The day in the workshop, wherever the browser is: the one that makes the PDF files keeps the time of Greenwich.
const dayFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone });
const CALENDAR_DAY = { weekday: 'short', day: 'numeric', month: 'long' };
const calendarFormat = new Intl.DateTimeFormat(locale, CALENDAR_DAY);
const calendarFormatWithYear = new Intl.DateTimeFormat(locale, { ...CALENDAR_DAY, year: 'numeric' });

/** `coins` are grosze or pence. */
export const formatMoney = (coins) => moneyFormat.format(coins / SMALL_COINS);

export const formatDecimal = (number) => decimalFormat.format(number);

export const formatMetres = (millimetres) => formatDecimal(millimetres / MILLIMETRES_IN_METRE);

/** The way people say it: 50 cm, but 1 m. */
export const formatSpacing = (millimetres) =>
  (millimetres < MILLIMETRES_IN_METRE ? `${formatDecimal(millimetres / 10)} cm` : `${formatMetres(millimetres)} m`);

export const formatMoment = (timestamp) => momentFormat.format(timestamp);

export const formatDay = (timestamp) => dayFormat.format(timestamp);

/**
 * For a day kept as yyyy-mm-dd, with the year unless it is this one. Read at noon, or a time zone could turn
 * it into the day before.
 */
export const formatCalendarDay = (day) => {
  const date = new Date(`${day}T12:00`);
  return (date.getFullYear() === new Date().getFullYear() ? calendarFormat : calendarFormatWithYear).format(date);
};

const withinLimit = (number, max) => (number > 0 && number <= max ? number : null);

/** Both parsers return null for anything that is not a plain positive number within the limit. */
export const parseMetres = (text) => {
  const typed = text.trim();
  if (!typedMetres.test(typed)) return null;
  return withinLimit(Math.round(Number(typed.replace(',', '.')) * MILLIMETRES_IN_METRE), MAX_SIDE_MM);
};

export const parseWholeNumber = (text) => {
  const typed = text.trim();
  return WHOLE_NUMBER_PATTERN.test(typed) ? withinLimit(Number(typed), MAX_QUANTITY) : null;
};
