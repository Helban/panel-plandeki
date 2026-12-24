import { element } from './dom.js';
import { formatCalendarDay, formatMetres, formatMoment, formatSpacing } from './format.js';
import { stageName } from './order-facts.js';
import texts from './texts/pl.js';

const FORMATS = {
  quantity: (pieces) => String(pieces),
  widthMm: (side) => `${formatMetres(side)}\u00a0m`,
  heightMm: (side) => `${formatMetres(side)}\u00a0m`,
  eyeletSpacingMm: formatSpacing,
  installation: (isOrdered) => (isOrdered ? texts.withInstallation : texts.withoutInstallation),
};

const correction = ({ linePosition, field, from, to, replacesReading }) => {
  const place = texts.history.place(linePosition, texts.subjects[field]);
  const now = FORMATS[field](to);
  if (from === null) return texts.history.filledIn(place, now);
  const before = FORMATS[field](from);
  return replacesReading ? texts.history.corrected(place, before, now) : texts.history.changedAgain(place, before, now);
};

const dayChange = ({ from, to }) => {
  if (!to) return texts.history.dayRemoved(formatCalendarDay(from));
  return from ? texts.history.dayMoved(formatCalendarDay(from), formatCalendarDay(to)) : texts.history.daySet(formatCalendarDay(to));
};

/** `order` tells whether the last stage is an installation; without one nothing has been moved yet. */
export const eventSentence = (event, order) => {
  if (event.kind === 'lineCorrected') return correction(event);
  if (['lineAdded', 'lineRemoved', 'lineMatched'].includes(event.kind)) return texts.history[event.kind](event.linePosition, event.to);
  if (event.kind === 'daySet') return dayChange(event);
  if (event.kind === 'stageMoved') return texts.history.stageMoved(stageName(event.from, order), stageName(event.to, order));
  return texts.history[event.kind](event.to);
};

export const historyList = (order) =>
  element(
    'ol',
    { className: 'history' },
    ...order.history.map((event) => element(
      'li',
      {},
      element('time', { className: 'soft', dateTime: new Date(event.at).toISOString() }, formatMoment(event.at)),
      element('span', { className: 'actor' }, texts.actors[event.actor]),
      element('span', {}, eventSentence(event, order)),
    )),
  );
