import { element } from './dom.js';
import { formatDay } from './format.js';
import { lockedLines } from './locked-line.js';
import { sums } from './sums.js';
import texts from './texts/pl.js';

/** On the page it takes the place of the buttons, so the person sees it where they have just pressed. */
const answerGiven = ({ status, answeredAt }) =>
  element('p', { id: 'answer-given', className: 'answer-given', tabIndex: -1 }, texts.answerGiven[status](formatDay(answeredAt)));

/** The quote itself, without a single button: the customer's page, its print and the PDF file all show this. */
export const quoteSheet = (quote) => [
  element('h1', {}, texts.quoteTitle(quote.number)),
  element('p', { className: 'soft' }, formatDay(quote.sentAt)),
  element('address', {}, element('strong', {}, quote.customer.name || texts.unnamedCustomer), quote.customer.person, element('br'), quote.customer.address),
  lockedLines(quote.lines),
  sums(quote.total),
  ...(quote.status === 'sent' ? [] : [answerGiven(quote)]),
];
