const INCHES_IN_FOOT = 12;
const STATED_AMOUNT = /^(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*(\p{L}*|'|")\.?$/u;
const FEET_AND_INCHES = /^(\d+)\s*(?:ft\.?|feet|foot|')\s*(\d+(?:\.\d+)?)\s*(?:in\.?|inch|inches|")?$/;
const UNITS = new Map([
  ...['metre', 'metres', 'meter', 'meters'].map((name) => [name, 'm']),
  ...['centimetre', 'centimetres', 'centimeter', 'centimeters'].map((name) => [name, 'cm']),
  ...['millimetre', 'millimetres', 'millimeter', 'millimeters'].map((name) => [name, 'mm']),
  ...['foot', 'feet', '\''].map((name) => [name, 'ft']),
  ...['inch', 'inches', '"'].map((name) => [name, 'in']),
]);

const withPlainMarks = (text) => text.toLowerCase().replace(/[′’]/g, '\'').replace(/[″”]/g, '"');

/** "4 pcs" is 4 pieces, "3.5 m" 3.5 metres and "8 ft 6 in" 102 inches. Returns null for anything longer than an amount with its unit. */
const amountIn = (text) => {
  const plain = withPlainMarks(text);
  const [, feet, inches] = plain.match(FEET_AND_INCHES) ?? [];
  if (feet) return { value: Number(feet) * INCHES_IN_FOOT + Number(inches), unit: 'in' };
  const [, whole, fraction = '', unit] = plain.match(STATED_AMOUNT) ?? [];
  return whole ? { value: Number(`${whole.replaceAll(',', '')}${fraction}`), unit: UNITS.get(unit) ?? unit } : null;
};

/** The words a reading is written in, and how to understand what the customer wrote. */
export const WORDS = {
  notGiven: 'NONE',
  otherUnit: 'OTHER',
  lengthUnits: ['mm', 'cm', 'm', 'in', 'ft'],
  hasInches: true,
  sources: { message: 'MESSAGE', document: 'DOCUMENT', both: 'BOTH' },
  pieces: ['', 'pcs', 'pcs.', 'pc', 'pc.', 'piece', 'pieces', 'off', 'no', 'no.', 'nos', 'ea', 'each', 'unit', 'units'],
  answers: new Map([['yes', true], ['no', false]]),
  decimalMark: '.',
  amountIn,
};
