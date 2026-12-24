const MAX_SIDE_MM = 1_000_000;
const MAX_QUANTITY = 10_000;
const MAX_COLOR = 60;

const wholeNumberUpTo = (max) => (value) => Number.isSafeInteger(value) && value >= 1 && value <= max;

export const isQuantity = wholeNumberUpTo(MAX_QUANTITY);
export const isSide = wholeNumberUpTo(MAX_SIDE_MM);

const isColor = (value) => typeof value === 'string' && value.trim() !== '' && value.length <= MAX_COLOR;

/** What a person may change on a line: the column behind the field and the values it takes. */
const CORRECTABLE = {
  quantity: { column: 'quantity', accepts: isQuantity },
  widthMm: { column: 'width_mm', accepts: isSide },
  heightMm: { column: 'height_mm', accepts: isSide },
  eyeletSpacingMm: { column: 'eyelet_spacing_mm', accepts: isSide },
  color: { column: 'color', accepts: isColor },
  installation: { column: 'installation', accepts: (value) => typeof value === 'boolean' },
};

export const columnOf = (field) => CORRECTABLE[field].column;

/** Returns the field, its column and the stored value, or null when the correction makes no sense. */
export const parseCorrection = ({ field, value }) => {
  if (!Object.hasOwn(CORRECTABLE, field)) return null;
  const { column, accepts } = CORRECTABLE[field];
  if (!accepts(value)) return null;
  return { field, column, stored: typeof value === 'boolean' ? Number(value) : value };
};
