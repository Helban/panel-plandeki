import { isQuantity, isSide } from './corrections.js';
import { isCountedInPieces, toMillimetres } from './units.js';

const MESSAGE_ONLY = 'WIADOMOSC';
const STATED_AMOUNT = /^(\d{1,3}(?:[ \u00a0]\d{3})+|\d+)(?:[.,](\d+))?\s*(\p{L}*)\.?$/u;
const METRES = /^metr(?:y|a|ów)?$/;

/** "4 szt." is 4 pieces and "3,5 m" is 3.5 metres. Returns null for anything longer than an amount with its unit. */
const amountIn = (text) => {
  const [, whole, fraction = '0', unit] = text.toLowerCase().match(STATED_AMOUNT) ?? [];
  return whole ? { value: Number(`${whole.replace(/\D/g, '')}.${fraction}`), unit: METRES.test(unit) ? 'm' : unit } : null;
};

const sideIn = (text) => {
  const amount = amountIn(text);
  const side = amount && toMillimetres(amount);
  return isSide(side) ? side : null;
};

const piecesIn = (text) => {
  const amount = amountIn(text);
  return amount && isCountedInPieces(amount.unit) && isQuantity(amount.value) ? amount.value : null;
};

const ANSWERS = new Map([['tak', true], ['nie', false]]);

/** What the model may call a field, the field of a line, and how a value of it is read from the client's words. */
const FIELDS = {
  quantity: { field: 'quantity', valueIn: piecesIn },
  width: { field: 'widthMm', valueIn: sideIn },
  height: { field: 'heightMm', valueIn: sideIn },
  eyeletSpacing: { field: 'eyeletSpacingMm', valueIn: sideIn },
  color: { field: 'color', valueIn: (text) => text },
  installation: { field: 'installation', valueIn: (text) => ANSWERS.get(text.toLowerCase()) ?? null },
};
export const COMPARED_FIELDS = Object.keys(FIELDS);

const compared = ({ field: name, inMessage, inDocument }) => {
  const { field, valueIn } = FIELDS[COMPARED_FIELDS.find((known) => known.toLowerCase() === name.toLowerCase())];
  const [message, document] = [inMessage, inDocument].map((words) => ({ text: words.trim(), value: valueIn(words.trim()) }));
  const isDifferent = message.text !== '' && document.text !== '' && (message.value === null || message.value !== document.value);
  return { field, message, document, isDifferent };
};

const comparedIn = ({ differences = [] }) => differences.map(compared);

/** The fields for which the message and the document say two things. */
export const differencesIn = (item) => comparedIn(item).filter(({ isDifferent }) => isDifferent);

/** Reported by the model as a difference, but it is none: 3 m and 300 cm, or a value that only one of the two gives. */
export const agreedIn = (item) =>
  comparedIn(item)
    .filter(({ isDifferent }) => !isDifferent)
    .map(({ field, message, document }) => ({ field, value: [message.value, document.value].find((value) => value !== null && value !== '') ?? null }));

/** Nobody but a person can tell whether something was read well from a document: the code sees only the message. */
export const isFromDocument = ({ seenIn }) => seenIn !== undefined && seenIn.toUpperCase() !== MESSAGE_ONLY;
