import { columnOf, isQuantity, isSide } from './corrections.js';
import { agreedIn, differencesIn } from './differences.js';
import { isCountedInPieces, toMillimetres } from './units.js';

const MAX_TEXT = 300;

const storedFlag = (flag) => (flag === null ? null : Number(flag));

/** The schema cannot limit the length of a text, so the code does. */
export const clip = (text) => text.trim().slice(0, MAX_TEXT);

const usableSide = ({ value, unit, inches }, edition) => {
  const side = toMillimetres({ value, unit, inches }, edition);
  return isSide(side) ? side : null;
};

/** Zero is an answer too: a sheet without eyelets. */
const usableSpacing = (value, unit, edition) => (value === 0 ? 0 : usableSide({ value, unit }, edition));

/** The model may change the case of a listed value. A code that is not in our catalogue counts as no match. */
const matchedCode = (code, { catalogue }) => catalogue.find((known) => known.code === code.toUpperCase())?.code ?? null;

/**
 * What we sell is counted in whole pieces: for "36 m²" of it a person has to say how many. Of things we do not
 * sell any amount stays as it was written, 2.5 tonnes too.
 */
const usableQuantity = ({ quantity, quantityUnit }, isMatched, edition) => {
  const isUsable = isMatched ? isQuantity(quantity) && isCountedInPieces(quantityUnit, edition) : quantity > 0;
  return isUsable ? quantity : null;
};

const EMPTY = { color: '' };

/**
 * What comparing the message with the document changes in a row. Where the two differ, nothing is picked, whatever the
 * model has put there: a person chooses. Where they agree after all, the value the model has left out comes back.
 */
const settledBySources = (item, row, edition) => ({
  ...Object.fromEntries(agreedIn(item, edition)
    .map(({ field, value }) => [columnOf(field), typeof value === 'boolean' ? Number(value) : value])
    .filter(([column, value]) => value !== null && row[column] === (EMPTY[column] ?? null))),
  ...Object.fromEntries(differencesIn(item, edition).map(({ field }) => [columnOf(field), EMPTY[field] ?? null])),
});

const lineFromItem = (item, edition) => {
  const code = matchedCode(item.catalogueCode, edition);
  const row = {
    name: clip(item.name),
    catalogue_code: code,
    quantity: usableQuantity(item, code !== null, edition),
    quantity_unit: code !== null || isCountedInPieces(item.quantityUnit, edition) ? '' : clip(item.quantityUnit),
    width_mm: usableSide({ value: item.width, unit: item.widthUnit, inches: item.widthInches }, edition),
    height_mm: usableSide({ value: item.height, unit: item.heightUnit, inches: item.heightInches }, edition),
    color: clip(item.color),
    eyelet_spacing_mm: usableSpacing(item.eyeletSpacing, item.eyeletUnit, edition),
    installation: storedFlag(item.installation),
    source_text: item.sourceText.trim(),
  };
  return { ...row, ...settledBySources(item, row, edition) };
};

export const lineId = (enquiryId, position) => `${enquiryId}-${position}`;

/** Turns a reading into rows of enquiry_lines. The position of a line is the place of its item in the reading. */
export const linesFromReading = (enquiryId, { items }, edition) =>
  items.map((item, index) => ({
    id: lineId(enquiryId, index + 1),
    enquiry_id: enquiryId,
    position: index + 1,
    ...lineFromItem(item, edition),
  }));

/** A line a person is going to fill in. It starts as the item sold most often. */
export const emptyLine = (enquiryId, position, { codes }) => ({
  id: lineId(enquiryId, position),
  enquiry_id: enquiryId,
  position,
  name: '',
  catalogue_code: codes.usual,
  quantity: null,
  quantity_unit: '',
  width_mm: null,
  height_mm: null,
  color: '',
  eyelet_spacing_mm: null,
  installation: null,
  source_text: '',
});

const stated = (number, unit, { decimalMark }) =>
  (number === null ? null : { unit, text: [String(number).replace('.', decimalMark), unit].filter(Boolean).join(' ') });

const statedSize = (number, listedUnit, { words, inches = null }) => {
  const unit = listedUnit.toUpperCase();
  if (number !== null && inches !== null) return stated(number, `${listedUnit} ${inches} in`, words);
  if (unit === words.otherUnit) return stated(number, '', words);
  return stated(number, unit === words.notGiven ? null : listedUnit, words);
};

/**
 * What the client wrote in a field, also when it was not usable: "4" without a unit, or "25 kg" of a thing sold
 * in pieces. A size without a unit has the unit null, and one in a unit outside our list an empty one.
 */
export const statedIn = (item, edition) => ({
  quantity: stated(item.quantity, isCountedInPieces(item.quantityUnit, edition) ? '' : item.quantityUnit, edition.words),
  widthMm: statedSize(item.width, item.widthUnit, { words: edition.words, inches: item.widthInches }),
  heightMm: statedSize(item.height, item.heightUnit, { words: edition.words, inches: item.heightInches }),
  eyeletSpacingMm: statedSize(item.eyeletSpacing, item.eyeletUnit, { words: edition.words }),
  installation: null,
});
