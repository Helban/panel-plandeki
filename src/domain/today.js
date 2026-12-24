import { dayInPoland } from './orders.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_DAYS = 30;
// The customer has an answer from us only while a quote is with them, or once they have decided about it.
const ANSWERED = ['sent', 'accepted', 'rejected'];

const isoDay = (timestamp) => new Date(timestamp).toISOString().slice(0, 10);

/** Monday and Sunday of the week that is going on in Poland, as yyyy-mm-dd. */
export const weekOf = (now) => {
  const today = Date.parse(dayInPoland(now));
  const daysSinceMonday = (new Date(today).getUTCDay() + 6) % 7;
  const monday = today - daysSinceMonday * DAY_MS;
  return { from: isoDay(monday), to: isoDay(monday + 6 * DAY_MS) };
};

const numbersOf = (records) => records.map(({ number }) => number);

/**
 * What the owner looks at in the morning. Only what belongs to each list is given, never a count beside it:
 * the page counts the list it shows, so the two cannot differ.
 */
export const todayView = ({ enquiries, quotes, orders }, now) => {
  const week = weekOf(now);
  const accepted = quotes.filter(({ status, answeredAt }) => status === 'accepted' && answeredAt >= now - RECENT_DAYS * DAY_MS);
  return {
    unanswered: enquiries.filter(({ quote }) => !ANSWERED.includes(quote?.status)).map(({ id }) => id),
    toApprove: numbersOf(quotes.filter(({ status }) => status === 'waiting')),
    thisWeek: numbersOf(orders.filter(({ day }) => day >= week.from && day <= week.to)),
    late: numbersOf(orders.filter(({ isLate }) => isLate)),
    accepted: numbersOf(accepted),
    acceptedNet: accepted.reduce((sum, { total }) => sum + total.net, 0),
  };
};
