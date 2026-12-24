import { element } from './dom.js';
import { drawing } from './drawing.js';
import { formatDecimal, formatMoney, formatSpacing } from './format.js';
import texts from './texts/pl.js';

const SQUARE_MILLIMETRES_IN_SQUARE_METRE = 1_000_000;

const priceExplanation = (line) => {
  if (!line.price) return null;
  const isByArea = line.item.unit === 'm2';
  const amount = isByArea
    ? (line.quantity * line.widthMm * line.heightMm) / SQUARE_MILLIMETRES_IN_SQUARE_METRE
    : line.quantity;
  const material = texts.materialPrice({
    amount: formatDecimal(amount),
    unit: isByArea ? texts.units.m2 : texts.units.piece,
    price: formatMoney(line.item.priceNet),
  });
  const { installationNet } = line.price;
  if (!installationNet) return material;
  const perPiece = formatMoney(installationNet / line.quantity);
  return `${material}, ${texts.installationPrice({ quantity: line.quantity, price: perPiece })}`;
};

const paragraph = (text, className = '') => (text ? [element('p', { className }, text)] : []);

/** The drawing and the words of a line, the same in the enquiry, in the quote and for the customer. */
export const lineDescription = (line, { unknownEyelets, source }) => {
  const eyelets = line.eyeletSpacingMm === null ? unknownEyelets : texts.eyelets(formatSpacing(line.eyeletSpacingMm));
  const picture = drawing(line);
  return element(
    'div',
    { className: 'what' },
    ...(picture ? [picture] : []),
    element(
      'div',
      { className: 'words' },
      element('p', { className: 'name' }, line.item?.name ?? line.name),
      ...paragraph([line.color && texts.color(line.color), eyelets].filter(Boolean).join(', ')),
      ...(source ? [element('blockquote', { className: 'soft' }, `„${source}”`)] : []),
      ...paragraph(priceExplanation(line), 'soft'),
    ),
  );
};
