const MILLIMETRES_IN = { mm: 1, cm: 10, m: 1000 };
const PIECES = ['', 'szt', 'szt.', 'sztuk', 'sztuka', 'sztuki'];

/** A reading keeps the number and the unit as they stand in the text. Without a unit there is no size. */
export const toMillimetres = ({ value, unit }) => {
  const millimetres = MILLIMETRES_IN[unit.toLowerCase()];
  return value === null || !millimetres ? null : Math.round(value * millimetres);
};

export const isCountedInPieces = (unit) => PIECES.includes(unit.trim().toLowerCase());
