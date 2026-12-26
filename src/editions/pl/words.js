const STATED_AMOUNT = /^(\d{1,3}(?:[ \u00a0]\d{3})+|\d+)(?:[.,](\d+))?\s*(\p{L}*)\.?$/u;
const METRES = /^metr(?:y|a|ów)?$/;

/** "4 szt." is 4 pieces and "3,5 m" is 3.5 metres. Returns null for anything longer than an amount with its unit. */
const amountIn = (text) => {
  const [, whole, fraction = '0', unit] = text.toLowerCase().match(STATED_AMOUNT) ?? [];
  return whole ? { value: Number(`${whole.replace(/\D/g, '')}.${fraction}`), unit: METRES.test(unit) ? 'm' : unit } : null;
};

/** The words a reading is written in, and how to understand what the customer wrote. */
export const WORDS = {
  notGiven: 'BRAK',
  otherUnit: 'INNA',
  lengthUnits: ['mm', 'cm', 'm'],
  hasInches: false,
  sources: { message: 'WIADOMOSC', document: 'DOKUMENT', both: 'OBA' },
  pieces: ['', 'szt', 'szt.', 'sztuk', 'sztuka', 'sztuki'],
  answers: new Map([['tak', true], ['nie', false]]),
  decimalMark: ',',
  amountIn,
};
