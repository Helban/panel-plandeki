const SQUARE_MILLIMETRES_IN_SQUARE_METRE = 1_000_000n;
const VAT_PERCENT = 23n;

/** Whole numbers all the way: amounts are in grosze and a half goes up. */
const divideRoundingHalfUp = (dividend, divisor) => (dividend + divisor / 2n) / divisor;

const materialNet = ({ quantity, widthMm, heightMm }, item) => {
  const pieces = BigInt(quantity) * BigInt(item.priceNet);
  if (item.unit === 'piece') return pieces;
  return divideRoundingHalfUp(pieces * BigInt(widthMm) * BigInt(heightMm), SQUARE_MILLIMETRES_IN_SQUARE_METRE);
};

/** Expects a line with nothing missing; see blockingIssues in line-issues.js. */
export const priceLine = (line, { item, installation }) => {
  const material = Number(materialNet(line, item));
  const installationNet = line.installation ? line.quantity * installation.priceNet : 0;
  return { materialNet: material, installationNet, net: material + installationNet };
};

export const priceTotal = (lineNets) => {
  const net = lineNets.reduce((sum, lineNet) => sum + lineNet, 0);
  const vat = Number(divideRoundingHalfUp(BigInt(net) * VAT_PERCENT, 100n));
  return { net, vat, gross: net + vat };
};
