import { isQuantity, isSide } from './corrections.js';
import { isCountedInPieces, toMillimetres } from './units.js';

const NOT_GIVEN = 'BRAK';
const MAX_TEXT = 300;

const storedFlag = (flag) => (flag === null ? null : Number(flag));

/** The schema cannot limit the length of a text, so the code does. */
export const clip = (text) => text.trim().slice(0, MAX_TEXT);

const usableSide = (value, unit) => {
  const side = toMillimetres({ value, unit });
  return isSide(side) ? side : null;
};

/** The model may change the case of a listed value. A code that is not in our catalogue counts as no match. */
const matchedCode = (code, catalogueCodes) => catalogueCodes.find((known) => known === code.toUpperCase()) ?? null;

/** Something sold in pieces cannot be ordered in kilograms: then a person has to say how many. */
const usableQuantity = ({ quantity, quantityUnit }, isMatched) =>
  (isQuantity(quantity) && (!isMatched || isCountedInPieces(quantityUnit)) ? quantity : null);

const lineFromItem = (item, catalogueCodes) => {
  const code = matchedCode(item.catalogueCode, catalogueCodes);
  return {
    name: clip(item.name),
    catalogue_code: code,
    quantity: usableQuantity(item, code !== null),
    quantity_unit: code !== null || isCountedInPieces(item.quantityUnit) ? '' : clip(item.quantityUnit),
    width_mm: usableSide(item.width, item.widthUnit),
    height_mm: usableSide(item.height, item.heightUnit),
    color: clip(item.color),
    eyelet_spacing_mm: usableSide(item.eyeletSpacing, item.eyeletUnit),
    installation: storedFlag(item.installation),
    source_text: item.sourceText.trim(),
  };
};

export const lineId = (enquiryId, position) => `${enquiryId}-${position}`;

/** Turns a reading into rows of enquiry_lines. The position of a line is the place of its item in the reading. */
export const linesFromReading = (enquiryId, { items }, catalogueCodes) =>
  items.map((item, index) => ({
    id: lineId(enquiryId, index + 1),
    enquiry_id: enquiryId,
    position: index + 1,
    ...lineFromItem(item, catalogueCodes),
  }));

/** A line a person is going to fill in. It starts as the item sold most often. */
export const emptyLine = (enquiryId, position) => ({
  id: lineId(enquiryId, position),
  enquiry_id: enquiryId,
  position,
  name: '',
  catalogue_code: 'PL-650',
  quantity: null,
  quantity_unit: '',
  width_mm: null,
  height_mm: null,
  color: '',
  eyelet_spacing_mm: null,
  installation: null,
  source_text: '',
});

const decimalComma = (number) => String(number).replace('.', ',');

const stated = (number, unit) => (number === null ? null : { unit, text: [decimalComma(number), unit].filter(Boolean).join(' ') });

const statedSize = (number, unit) => stated(number, unit.toUpperCase() === NOT_GIVEN ? null : unit);

/**
 * What the client wrote in a field, also when it was not usable: "4" without a unit, or "25 kg" of a thing sold
 * in pieces. A size without a unit has the unit null.
 */
export const statedIn = (item) => ({
  quantity: stated(item.quantity, isCountedInPieces(item.quantityUnit) ? '' : item.quantityUnit),
  widthMm: statedSize(item.width, item.widthUnit),
  heightMm: statedSize(item.height, item.heightUnit),
  eyeletSpacingMm: statedSize(item.eyeletSpacing, item.eyeletUnit),
  installation: null,
});
