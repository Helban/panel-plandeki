const LIKELY_SIDE_MM = { min: 200, max: 30_000 };
const LIKELY_MAX_QUANTITY = 200;

const normalise = (text) => text.toLowerCase().replace(/\s+/g, ' ').trim();

const isUnlikelySide = (side) => side !== null && (side < LIKELY_SIDE_MM.min || side > LIKELY_SIDE_MM.max);

const missingFields = (line, item) => {
  const needed = item?.unit === 'piece'
    ? ['quantity', 'installation']
    : ['quantity', 'widthMm', 'heightMm', 'installation'];
  return needed.filter((field) => line[field] === null);
};

/**
 * What a person has to look at before the line can be trusted.
 * A `blocking` issue means there is no price yet, the others only ask for a second look.
 */
export const lineIssues = (line, item, enquiryBody) => {
  const issues = missingFields(line, item).map((field) => ({ kind: 'missing', field, blocking: true }));
  if (!item) issues.push({ kind: 'notInCatalogue', field: 'catalogueCode', blocking: true });

  for (const field of ['widthMm', 'heightMm']) {
    if (isUnlikelySide(line[field])) issues.push({ kind: 'unlikely', field, blocking: false });
  }
  if (line.quantity > LIKELY_MAX_QUANTITY) issues.push({ kind: 'unlikely', field: 'quantity', blocking: false });

  const source = normalise(line.sourceText);
  if (!source || !normalise(enquiryBody).includes(source)) {
    issues.push({ kind: 'sourceNotFound', field: 'sourceText', blocking: false });
  }
  return issues;
};
