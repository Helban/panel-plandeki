import { element } from './dom.js';
import { formatMetres, formatMoney } from './format.js';
import { lineDescription } from './line-description.js';
import texts from './texts/pl.js';

const amountOf = ({ item, quantity, widthMm, heightMm }) => {
  const pieces = `${quantity} ${texts.units.piece}`;
  return item.unit === 'm2' ? [pieces, texts.sides(formatMetres(widthMm), formatMetres(heightMm))] : [pieces];
};

/** A line nobody can change any more: it has a quote. */
const lockedLine = (line) =>
  element(
    'li',
    { className: 'locked-line' },
    lineDescription(line, { unknownEyelets: () => texts.eyeletsToSettle }),
    element('p', { className: 'amount-ordered' }, ...amountOf(line).map((part) => element('span', {}, part))),
    // The crew gets no prices from the Worker.
    ...(line.price ? [element('p', { className: 'locked-net' }, formatMoney(line.price.net))] : []),
  );

export const lockedLines = (lines) =>
  element('div', { className: 'lines-area' }, element('ol', { className: 'lines' }, ...lines.map(lockedLine)));
