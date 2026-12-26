import { isQuantity, isSide } from './corrections.js';
import { isCountedInPieces, toMillimetres } from './units.js';

const sideIn = (text, edition) => {
  const amount = edition.words.amountIn(text);
  const side = amount && toMillimetres(amount, edition);
  return isSide(side) ? side : null;
};

const piecesIn = (text, edition) => {
  const amount = edition.words.amountIn(text);
  return amount && isCountedInPieces(amount.unit, edition) && isQuantity(amount.value) ? amount.value : null;
};

/** What the model may call a field, the field of a line, and how a value of it is read from the client's words. */
const FIELDS = {
  quantity: { field: 'quantity', valueIn: piecesIn },
  width: { field: 'widthMm', valueIn: sideIn },
  height: { field: 'heightMm', valueIn: sideIn },
  eyeletSpacing: { field: 'eyeletSpacingMm', valueIn: sideIn },
  color: { field: 'color', valueIn: (text) => text },
  installation: { field: 'installation', valueIn: (text, { words }) => words.answers.get(text.toLowerCase()) ?? null },
};
export const COMPARED_FIELDS = Object.keys(FIELDS);

const compared = ({ field: name, inMessage, inDocument }, edition) => {
  const { field, valueIn } = FIELDS[COMPARED_FIELDS.find((known) => known.toLowerCase() === name.toLowerCase())];
  const [message, document] = [inMessage, inDocument].map((stated) => ({ text: stated.trim(), value: valueIn(stated.trim(), edition) }));
  const isDifferent = message.text !== '' && document.text !== '' && (message.value === null || message.value !== document.value);
  return { field, message, document, isDifferent };
};

const comparedIn = ({ differences = [] }, edition) => differences.map((difference) => compared(difference, edition));

/** The fields for which the message and the document say two things. */
export const differencesIn = (item, edition) => comparedIn(item, edition).filter(({ isDifferent }) => isDifferent);

/** Reported by the model as a difference, but it is none: 3 m and 300 cm, or a value that only one of the two gives. */
export const agreedIn = (item, edition) =>
  comparedIn(item, edition)
    .filter(({ isDifferent }) => !isDifferent)
    .map(({ field, message, document }) => ({ field, value: [message.value, document.value].find((value) => value !== null && value !== '') ?? null }));

/** Nobody but a person can tell whether something was read well from a document: the code sees only the message. */
export const isFromDocument = ({ seenIn }, { words }) => seenIn !== undefined && seenIn.toUpperCase() !== words.sources.message;
