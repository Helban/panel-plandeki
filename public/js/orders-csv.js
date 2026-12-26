import { stageName } from './order-facts.js';
import { orderedArea, piecesOf } from './order-amounts.js';
import texts from './texts.js';

// What Excel expects of a file opened with a double click: the separator and the decimal mark of its language, and a mark in
// front that says the letters are UTF-8.
const { separator, columns } = texts.csv;
const { decimalMark, locale } = texts.numbers;
const LINE_END = '\r\n';
const UTF8_MARK = '\ufeff';
const NEEDS_QUOTES = new RegExp(`["${separator}\\r\\n]`);
const STARTS_A_FORMULA = /^[=+\-@\t\r]/;
// "1/2" would turn into a date and "0012" into 12.
const LOOKS_LIKE_A_NUMBER = /^\d[\d\s.,:/e-]*$/i;
const SMALL_COINS = 100;
// Excel takes "18 gru 2026" for a date and shows it whole in a new column, all but 10 to 31 March. One in digits only
// never fits: ########.
const dayFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });

const amount = (coins) => (coins / SMALL_COINS).toFixed(2).replace('.', decimalMark);

const squareMetres = (area) => String(Number(area.toFixed(6))).replace('.', decimalMark);

/** Three letters for every month: Britain writes "Sept", which is not among the names Excel lists. */
const calendarDay = (day) => (day ? dayFormat.format(new Date(`${day}T12:00`)).replace(/(\p{L}{3})\p{L}+/u, '$1') : '');

/** Customers write their own names and subjects: nothing they wrote may turn into a formula or a number. */
const words = (text) => {
  const harmless = STARTS_A_FORMULA.test(text) || LOOKS_LIKE_A_NUMBER.test(text) ? `'${text}` : text;
  return NEEDS_QUOTES.test(harmless) ? `"${harmless.replaceAll('"', '""')}"` : harmless;
};

const cellsOf = (order) => [
  order.number,
  words(order.enquiry.subject),
  words(order.customer.name || texts.unnamedCustomer),
  words(order.customer.person),
  words(order.address),
  order.hasInstallation ? texts.installationChoices.yes : texts.installationChoices.no,
  stageName(order.stage, order),
  calendarDay(order.day),
  piecesOf(order),
  squareMetres(orderedArea(order)),
  amount(order.total.net),
  amount(order.total.vat),
  amount(order.total.gross),
];

export const ordersCsv = (orders) => {
  const rows = orders.toSorted((a, b) => a.number - b.number).map(cellsOf);
  return UTF8_MARK + [columns, ...rows].map((cells) => cells.join(separator) + LINE_END).join('');
};
