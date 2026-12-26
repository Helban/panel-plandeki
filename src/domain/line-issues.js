import { differencesIn, isFromDocument } from './differences.js';
import { statedIn } from './reading.js';

const LIKELY_SIDE_MM = { min: 200, max: 30_000 };
const LIKELY_MAX_QUANTITY = 200;

const normalise = (text) => text.toLowerCase().replace(/\s+/g, ' ').trim();

const isUnlikelySide = (side) => side !== null && (side < LIKELY_SIDE_MM.min || side > LIKELY_SIDE_MM.max);

const isEmpty = (value) => value === null || value === '';

/** A thing we do not sell has no price, so nothing but its quantity is worth asking for. */
const neededFields = (item) => {
  if (!item) return ['quantity'];
  return item.unit === 'piece' ? ['quantity', 'installation'] : ['quantity', 'widthMm', 'heightMm', 'installation'];
};

/** An empty field the price needs: nobody has read it, the client left it out, or wrote it in a way we cannot use. */
const emptyField = (field, readItem, edition) => {
  const issue = { kind: 'toFillIn', field, blocking: true };
  if (!readItem) return issue;
  const stated = statedIn(readItem, edition)[field];
  if (stated) return { ...issue, kind: stated.unit === null ? 'withoutUnit' : 'unusable', stated: stated.text };
  // Two different numbers in the message are not "left out": the conflict beside this issue tells about them.
  return readItem.conflict.trim() ? issue : { ...issue, kind: 'missing' };
};

const unlikelyFields = (line) => [
  ...['widthMm', 'heightMm'].filter((field) => isUnlikelySide(line[field])),
  ...(line.quantity > LIKELY_MAX_QUANTITY ? ['quantity'] : []),
];

const readingIssues = (line, readItem, { enquiryBody, isDecided, edition }) => {
  const source = normalise(line.sourceText);
  const isQuoted = source && normalise(enquiryBody).includes(source);
  const conflict = readItem.conflict.trim();
  return [
    ...(conflict && !isDecided ? [{ kind: 'conflict', field: 'conflict', blocking: false, stated: conflict }] : []),
    // What stands in the document cannot be looked for here, so the page asks to compare the two.
    ...(isQuoted || isFromDocument(readItem, edition) ? [] : [{ kind: 'sourceNotFound', field: 'sourceText', blocking: false }]),
  ];
};

/** Both values stay beside the field, also after one has been chosen, so that a wrong press can be put right. */
const differenceIssues = (line, item, { readItem, edition }) => {
  const needed = neededFields(item);
  return differencesIn(readItem, edition)
    .filter(({ field }) => item || needed.includes(field))
    .map(({ field, message, document }) => {
      const isOpen = isEmpty(line[field]);
      return { kind: 'difference', field, blocking: isOpen && needed.includes(field), isOpen, message, document };
    });
};

/**
 * What a person has to look at before the line can be trusted. A `blocking` issue means there is no price
 * yet, the others only ask for a second look. `readItem` is what the reading said, null for a line typed by hand.
 * `isCorrected` tells that a person has changed the line: with nothing left to fill in, a conflict is then settled.
 */
export const lineIssues = (line, item, { enquiryBody, readItem, isCorrected = false, edition }) => {
  const empty = neededFields(item).filter((field) => line[field] === null);
  const isDecided = isCorrected && empty.length === 0;
  const differences = readItem ? differenceIssues(line, item, { readItem, edition }) : [];
  const isTold = (field) => differences.some((difference) => difference.field === field);
  return [
    ...differences,
    ...empty.filter((field) => !isTold(field)).map((field) => emptyField(field, readItem, edition)),
    ...(item ? [] : [{ kind: 'notInCatalogue', field: 'catalogueCode', blocking: true }]),
    // The limits are those of tarpaulins: 500 leaflets are nothing unusual.
    ...(item ? unlikelyFields(line) : []).map((field) => ({ kind: 'unlikely', field, blocking: false })),
    ...(readItem ? readingIssues(line, readItem, { enquiryBody, isDecided, edition }) : []),
  ];
};
