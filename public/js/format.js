const MILLIMETRES_IN_METRE = 1000;
const GROSZE_IN_ZLOTY = 100;
const METRES_PATTERN = /^\d+(?:[.,]\d{1,3})?$/;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
// The Worker refuses anything above these too, see src/domain/corrections.js.
const MAX_SIDE_MM = 1_000_000;
const MAX_QUANTITY = 10_000;

// Without "always" Polish keeps four-digit amounts together: 4755,00 next to 12 755,00.
const moneyFormat = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN', useGrouping: 'always' });
const decimalFormat = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 3 });
const momentFormat = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
const CALENDAR_DAY = { weekday: 'short', day: 'numeric', month: 'long' };
const calendarFormat = new Intl.DateTimeFormat('pl-PL', CALENDAR_DAY);
const calendarFormatWithYear = new Intl.DateTimeFormat('pl-PL', { ...CALENDAR_DAY, year: 'numeric' });

export const formatMoney = (grosze) => moneyFormat.format(grosze / GROSZE_IN_ZLOTY);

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

/** Today where the person is, as yyyy-mm-dd. */
export const today = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
};

const withinLimit = (number, max) => (number > 0 && number <= max ? number : null);

/** Both parsers return null for anything that is not a plain positive number within the limit. */
export const parseMetres = (text) => {
  const typed = text.trim();
  if (!METRES_PATTERN.test(typed)) return null;
  return withinLimit(Math.round(Number(typed.replace(',', '.')) * MILLIMETRES_IN_METRE), MAX_SIDE_MM);
};

export const parseWholeNumber = (text) => {
  const typed = text.trim();
  return WHOLE_NUMBER_PATTERN.test(typed) ? withinLimit(Number(typed), MAX_QUANTITY) : null;
};
