const SQUARE_MILLIMETRES_IN_SQUARE_METRE = 1_000_000;

/** The ordered area in square metres, all pieces together. An item sold by the piece has none. */
export const areaOf = ({ item, quantity, widthMm, heightMm }) =>
  (item.unit === 'm2' ? (quantity * widthMm * heightMm) / SQUARE_MILLIMETRES_IN_SQUARE_METRE : 0);
