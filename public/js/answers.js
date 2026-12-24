import { formatMetres } from './format.js';
import texts from './texts/pl.js';

const COMMON_SIDES_MM = [2500, 3000, 3500];
const MILLIMETRES_IN = { m: 1000, cm: 10, mm: 1 };
// The sizes the panel does not question, see src/domain/line-issues.js.
const LIKELY_SIDE_MM = { min: 200, max: 30_000 };

const sideAnswer = (field, side) => {
  const label = `${formatMetres(side)} m`;
  return { key: side, label, name: `${texts.fields[field]} ${label}`, value: side };
};

/** "400" without a unit is almost certainly 4 m, meant in centimetres. */
const likelySides = (stated) =>
  Object.values(MILLIMETRES_IN)
    .map((millimetres) => Math.round(Number(stated.replace(',', '.')) * millimetres))
    .filter((side) => side >= LIKELY_SIDE_MM.min && side <= LIKELY_SIDE_MM.max);

const INSTALLATION_ANSWERS = [
  { key: 'yes', value: true },
  { key: 'no', value: false },
].map(({ key, value }) => ({ key, value, label: texts.installationAnswers[key], name: texts.installationAnswers[key] }));

/** Ready answers to put beside an issue, for a person who would rather press than type. */
export const answersTo = ({ kind, field, stated, blocking }) => {
  if (!blocking) return [];
  if (field === 'installation') return INSTALLATION_ANSWERS;
  if (field !== 'widthMm' && field !== 'heightMm') return [];
  if (kind === 'withoutUnit') return likelySides(stated).map((side) => sideAnswer(field, side));
  return kind === 'missing' ? COMMON_SIDES_MM.map((side) => sideAnswer(field, side)) : [];
};
