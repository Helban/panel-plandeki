const MILLIMETRES_IN = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };

/**
 * A reading keeps the number and the unit as they stand in the text. Without a unit, or in one this language does not
 * read, there is no size. `inches` are the ones after the feet, as in 8 ft 6 in: after anything else they make no sense.
 */
export const toMillimetres = ({ value, unit, inches = null }, { words }) => {
  const known = words.lengthUnits.find((name) => name === unit.toLowerCase());
  if (value === null || !known || (inches !== null && known !== 'ft')) return null;
  return Math.round(value * MILLIMETRES_IN[known] + (inches ?? 0) * MILLIMETRES_IN.in);
};

export const isCountedInPieces = (unit, { words }) => words.pieces.includes(unit.trim().toLowerCase());
