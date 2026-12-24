import { statedIn } from './reading.js';

const LIKELY_SIDE_MM = { min: 200, max: 30_000 };
const LIKELY_MAX_QUANTITY = 200;

const normalise = (text) => text.toLowerCase().replace(/\s+/g, ' ').trim();

const isUnlikelySide = (side) => side !== null && (side < LIKELY_SIDE_MM.min || side > LIKELY_SIDE_MM.max);

/** A thing we do not sell has no price, so nothing but its quantity is worth asking for. */
const neededFields = (item) => {
  if (!item) return ['quantity'];
  return item.unit === 'piece' ? ['quantity', 'installation'] : ['quantity', 'widthMm', 'heightMm', 'installation'];
};

/** An empty field the price needs: nobody has read it, the client left it out, or wrote it in a way we cannot use. */
const emptyField = (field, readItem) => {
  const issue = { kind: 'toFillIn', field, blocking: true };
  if (!readItem) return issue;
  const stated = statedIn(readItem)[field];
  if (stated) return { ...issue, kind: stated.unit === null ? 'withoutUnit' : 'unusable', stated: stated.text };
  // Two different numbers in the message are not "left out": the conflict beside this issue tells about them.
  return readItem.conflict.trim() && field !== 'installation' ? issue : { ...issue, kind: 'missing' };
};

const unlikelyFields = (line) => [
  ...['widthMm', 'heightMm'].filter((field) => isUnlikelySide(line[field])),
  ...(line.quantity > LIKELY_MAX_QUANTITY ? ['quantity'] : []),
];

const readingIssues = (line, readItem, enquiryBody) => {
  const source = normalise(line.sourceText);
  const isQuoted = source && normalise(enquiryBody).includes(source);
  const conflict = readItem.conflict.trim();
  return [
    ...(conflict ? [{ kind: 'conflict', field: 'conflict', blocking: false, stated: conflict }] : []),
    ...(isQuoted ? [] : [{ kind: 'sourceNotFound', field: 'sourceText', blocking: false }]),
  ];
};

/**
 * What a person has to look at before the line can be trusted. A `blocking` issue means there is no price
 * yet, the others only ask for a second look. `readItem` is what the reading said, null for a line typed by hand.
 */
export const lineIssues = (line, item, { enquiryBody, readItem }) => [
  ...neededFields(item).filter((field) => line[field] === null).map((field) => emptyField(field, readItem)),
  ...(item ? [] : [{ kind: 'notInCatalogue', field: 'catalogueCode', blocking: true }]),
  ...unlikelyFields(line).map((field) => ({ kind: 'unlikely', field, blocking: false })),
  ...(readItem ? readingIssues(line, readItem, enquiryBody) : []),
];
