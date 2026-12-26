import { areaOf } from './area.js';
import { element } from './dom.js';
import { drawing } from './drawing.js';
import { formatDecimal, formatMoney, formatSpacing } from './format.js';
import texts from './texts.js';

const priceExplanation = (line) => {
  if (!line.price) return null;
  const isByArea = line.item.unit === 'm2';
  const material = texts.materialPrice({
    amount: formatDecimal(isByArea ? areaOf(line) : line.quantity),
    unit: isByArea ? texts.units.m2 : texts.units.piece,
    price: formatMoney(line.item.priceNet),
  });
  const { installationNet } = line.price;
  if (!installationNet) return material;
  const perPiece = formatMoney(installationNet / line.quantity);
  return `${material}, ${texts.installationPrice({ quantity: line.quantity, price: perPiece })}`;
};

/** Whoever sees no price has to be told about the installation in words. */
const installationOf = ({ isInstalled }) => {
  if (isInstalled === undefined) return '';
  return isInstalled ? texts.installationAnswers.yes : texts.installationAnswers.no;
};

const paragraph = (text, className = '') => (text ? [element('p', { className }, text)] : []);

const eyeletsOf = ({ eyeletSpacingMm, eyeletsStated }, unknownEyelets) => {
  if (eyeletSpacingMm === 0) return texts.noEyelets;
  return eyeletSpacingMm === null ? unknownEyelets(eyeletsStated) : texts.eyelets(formatSpacing(eyeletSpacingMm));
};

/** The drawing and the words of a line, the same in the enquiry, in the quote and for the customer. */
export const lineDescription = (line, { unknownEyelets, source, afterSource = [] }) => {
  const eyelets = eyeletsOf(line, unknownEyelets);
  const picture = drawing(line);
  // Eyelets are a matter of tarpaulins: nobody misses them on a screw.
  const details = [line.color && texts.color(line.color), line.item || line.eyeletSpacingMm !== null ? eyelets : ''];
  return element(
    'div',
    { className: 'what' },
    ...(picture ? [picture] : []),
    element(
      'div',
      { className: 'words' },
      element('p', { className: 'name' }, line.item?.name ?? line.name),
      ...paragraph(details.filter(Boolean).join(', ')),
      ...(source ? [element('blockquote', { className: 'soft' }, texts.quoted(source))] : []),
      ...afterSource,
      ...paragraph(priceExplanation(line), 'soft'),
      ...paragraph(installationOf(line)),
    ),
  );
};
