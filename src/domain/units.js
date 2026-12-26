const MILLIMETRES_IN = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };

/**
 * A reading keeps the number and the unit as they stand in the text. Without a unit there is no size. `inches` are the ones
 * after the feet, as in 8 ft 6 in.
 */
export const toMillimetres = ({ value, unit, inches }) => {
  const millimetres = MILLIMETRES_IN[unit.toLowerCase()];
  return value === null || !millimetres ? null : Math.round(value * millimetres + (inches ?? 0) * MILLIMETRES_IN.in);
};

export const isCountedInPieces = (unit, { words }) => words.pieces.includes(unit.trim().toLowerCase());
