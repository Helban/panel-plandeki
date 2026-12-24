export const STAGES = ['toSew', 'inSewing', 'ready', 'done'];

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
// Wide enough for every real date of installation, narrow enough to catch a year typed as 0206.
const MAX_YEARS_AWAY = 2;

/** Returns null for anything that is not one of our stages. */
export const parseStage = (stage) => (STAGES.includes(stage) ? stage : null);

const isRealDay = (day) => {
  const timestamp = Date.parse(`${day}T00:00:00Z`);
  // JavaScript turns 31 February into 3 March; a real day comes back unchanged.
  return !Number.isNaN(timestamp) && new Date(timestamp).toISOString().startsWith(day);
};

/** A day as yyyy-mm-dd, or an empty string for "not set yet". Returns null when it is neither. */
export const parseDay = (day, now) => {
  if (day === '') return '';
  if (typeof day !== 'string' || !DAY_PATTERN.test(day) || !isRealDay(day)) return null;
  return Math.abs(Date.parse(day) - now) <= MAX_YEARS_AWAY * YEAR_MS ? day : null;
};

const polishDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' });

/** Today in the workshop, as yyyy-mm-dd, whatever clock the Worker or the browser goes by. */
export const dayInPoland = (now) => polishDay.format(now);

export const isLate = ({ day, stage }, now) => day !== '' && stage !== 'done' && day < dayInPoland(now);

/** The lines come from the accepted quote, so an order has no copy of its own that could differ. */
export const orderView = (order, { quote, enquiry, customer, deadline, history, now }) => ({
  number: order.quote_number,
  stage: order.stage,
  day: order.day,
  isLate: isLate(order, now),
  // The customer's own words. Whoever plans the day needs them, and the day itself is still empty.
  deadline,
  address: order.address,
  hasInstallation: quote.lines.some((line) => line.price.installationNet > 0),
  enquiry: { id: enquiry.id, subject: enquiry.subject },
  customer: { id: customer.id, name: customer.name, person: customer.person, phone: customer.phone },
  lines: quote.lines,
  total: quote.total,
  history,
});
