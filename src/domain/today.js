import { DAY_MS, isoDay } from './calendar.js';

const RECENT_DAYS = 30;
// The customer has an answer from us only while a quote is with them, or once they have decided about it.
const ANSWERED = ['sent', 'accepted', 'rejected'];

/** Monday and Sunday of the week that is going on in the workshop, as yyyy-mm-dd. */
export const weekOf = (now, { dayOf }) => {
  const today = Date.parse(dayOf(now));
  const daysSinceMonday = (new Date(today).getUTCDay() + 6) % 7;
  const monday = today - daysSinceMonday * DAY_MS;
  return { from: isoDay(monday), to: isoDay(monday + 6 * DAY_MS) };
};

const numbersOf = (records) => records.map(({ number }) => number);

/**
 * What the owner looks at in the morning. Only what belongs to each list is given, never a count or a
 * sum beside it: the page counts what it shows, so the two cannot differ.
 */
export const todayView = ({ enquiries, quotes, orders }, now, edition) => {
  const week = weekOf(now, edition);
  return {
    unanswered: enquiries.filter(({ quote }) => !ANSWERED.includes(quote?.status)).map(({ id }) => id),
    toApprove: numbersOf(quotes.filter(({ status }) => status === 'waiting')),
    // What is late has a list of its own, and what is done needs nobody any more.
    thisWeek: numbersOf(orders.filter(({ day, stage, isLate }) => day >= week.from && day <= week.to && stage !== 'done' && !isLate)),
    late: numbersOf(orders.filter(({ isLate }) => isLate)),
    accepted: numbersOf(quotes.filter(({ status, answeredAt }) => status === 'accepted' && answeredAt >= now - RECENT_DAYS * DAY_MS)),
  };
};
