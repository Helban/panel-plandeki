const MAX_SIDE_MM = 1_000_000;
const MAX_QUANTITY = 10_000;

const wholeNumberUpTo = (max) => (value) => Number.isSafeInteger(value) && value >= 1 && value <= max;

/** What a person may change on a line: the column behind the field and the values it takes. */
const CORRECTABLE = {
  quantity: { column: 'quantity', accepts: wholeNumberUpTo(MAX_QUANTITY) },
  widthMm: { column: 'width_mm', accepts: wholeNumberUpTo(MAX_SIDE_MM) },
  heightMm: { column: 'height_mm', accepts: wholeNumberUpTo(MAX_SIDE_MM) },
  eyeletSpacingMm: { column: 'eyelet_spacing_mm', accepts: wholeNumberUpTo(MAX_SIDE_MM) },
  installation: { column: 'installation', accepts: (value) => typeof value === 'boolean' },
};

/** Returns the field, its column and the stored value, or null when the correction makes no sense. */
export const parseCorrection = ({ field, value }) => {
  if (!Object.hasOwn(CORRECTABLE, field)) return null;
  const { column, accepts } = CORRECTABLE[field];
  if (!accepts(value)) return null;
  return { field, column, stored: typeof value === 'boolean' ? Number(value) : value };
};
