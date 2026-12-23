const MILLIMETRES_IN = { mm: 1, cm: 10, m: 1000 };

/** A reading keeps the number and the unit as they stand in the text. Without a unit there is no size. */
export const toMillimetres = ({ value, unit }) => {
  if (value === null || !(unit in MILLIMETRES_IN)) return null;
  return Math.round(value * MILLIMETRES_IN[unit]);
};
