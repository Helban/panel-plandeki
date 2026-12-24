import { stageName } from './order-facts.js';
import { orderedArea, piecesOf } from './order-amounts.js';
import texts from './texts/pl.js';

// What a Polish Excel expects of a file opened with a double click: semicolons, decimal commas and a mark
// in front that says the letters are UTF-8.
const SEPARATOR = ';';
const LINE_END = '\r\n';
const UTF8_MARK = '\ufeff';
const NEEDS_QUOTES = /[";\r\n]/;
const STARTS_A_FORMULA = /^[=+\-@\t\r]/;
// "1/2" would turn into a date and "0012" into 12.
const LOOKS_LIKE_A_NUMBER = /^\d[\d\s.,:/e-]*$/i;
const GROSZE_IN_ZLOTY = 100;
// Excel takes "18 gru 2026" for a date and shows it whole in a new column, all but 10 to 31 March. One in digits only
// never fits: ########.
const dayFormat = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });

const amount = (grosze) => (grosze / GROSZE_IN_ZLOTY).toFixed(2).replace('.', ',');

const squareMetres = (area) => String(Number(area.toFixed(6))).replace('.', ',');

const calendarDay = (day) => (day ? dayFormat.format(new Date(`${day}T12:00`)) : '');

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
  return UTF8_MARK + [texts.csv.columns, ...rows].map((cells) => cells.join(SEPARATOR) + LINE_END).join('');
};
