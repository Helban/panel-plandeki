import { CATALOGUE, CATALOGUE_CODES } from '../src/domain/catalogue.js';
import { lineIssues } from '../src/domain/line-issues.js';
import { linesFromReading } from '../src/domain/reading.js';

const accepted = (expected) => (Array.isArray(expected) ? expected : [expected]);
const isOneOf = (value, expected) => accepted(expected).includes(value);
const hasStem = (text, expected) => accepted(expected).some((stem) => (stem === null ? text === '' : text.toLowerCase().includes(stem)));

/** What is compared, each with the field of an issue that would warn about it. */
const FIELDS = {
  catalogueCode: ({ line, expected }) => isOneOf(line.catalogueCode, expected.code),
  quantity: ({ line, expected }) => isOneOf(line.quantity, expected.quantity),
  quantityUnit: ({ line, expected }) => line.quantityUnit.toLowerCase().startsWith(expected.unit) && (expected.unit !== '' || line.quantityUnit === ''),
  widthMm: ({ line, expected }) => isOneOf(line.widthMm, expected.width),
  heightMm: ({ line, expected }) => isOneOf(line.heightMm, expected.height),
  color: ({ line, expected }) => hasStem(line.color, expected.color),
  eyeletSpacingMm: ({ line, expected }) => isOneOf(line.eyeletSpacingMm, expected.eyelets),
  installation: ({ line, expected }) => isOneOf(line.installation, expected.installation),
  name: ({ line, expected }) => hasStem(line.name, expected.name),
};

/** Colour and eyelets of things we do not sell are nobody's business here, and a tarpaulin may be called anything. */
const comparedFields = (expected) => Object.keys(FIELDS).filter((field) => {
  if (field === 'name') return Boolean(expected.name);
  return expected.code !== null || !['color', 'eyeletSpacingMm'].includes(field);
});

const lineView = (row) => ({
  name: row.name,
  catalogueCode: row.catalogue_code,
  quantity: row.quantity,
  quantityUnit: row.quantity_unit,
  widthMm: row.width_mm,
  heightMm: row.height_mm,
  color: row.color,
  eyeletSpacingMm: row.eyelet_spacing_mm,
  installation: row.installation === null ? null : row.installation === 1,
  sourceText: row.source_text,
});

const wrongFields = (line, expected) => comparedFields(expected).filter((field) => !FIELDS[field]({ line, expected }));

/** A mark on the field itself, a conflict about that field, or a source that sends the person back to the message. */
const isMarked = (issues, field, conflict) => issues.some((issue) =>
  issue.field === field || issue.kind === 'sourceNotFound' || (issue.kind === 'conflict' && field === conflict));

/** Takes the read line that differs least from what was expected. */
const takeClosest = (lines, expected) => {
  const [closest] = lines.toSorted((a, b) => wrongFields(a.line, expected).length - wrongFields(b.line, expected).length);
  if (closest) lines.splice(lines.indexOf(closest), 1);
  return closest;
};

const isValue = (value, expected) => (typeof expected === 'string' ? hasStem(value ?? '', expected) : value === expected);

/** Both values have to stand beside the right field, each on its own side. */
const isDifferenceTold = (issues, { field, values: [inMessage, inDocument] }) => issues.some((issue) =>
  issue.kind === 'difference' && issue.field === field && isValue(issue.message.value, inMessage) && isValue(issue.document.value, inDocument));

const gradeLine = ({ line, issues }, expected, { conflict: enquiryConflict, isArguable }) => {
  const wrong = wrongFields(line, expected);
  const { between } = expected;
  const conflict = between?.field ?? enquiryConflict;
  const isTold = between ? isDifferenceTold(issues, between) : issues.some(({ kind }) => kind === 'conflict');
  return {
    values: comparedFields(expected).length,
    silent: wrong.filter((field) => !isMarked(issues, field, conflict)).map((field) => `${field}: ${line[field] ?? 'puste'}`),
    untold: conflict && !isTold && !isArguable ? [`${conflict}: ${line[conflict]}`] : [],
    marked: wrong.filter((field) => isMarked(issues, field, conflict)),
    needless: issues.filter(({ kind, field }) => kind === 'sourceNotFound' || (kind === 'conflict' && (!conflict || between))
      || (kind === 'difference' && field !== between?.field)).map(({ kind }) => kind),
  };
};

/** Goes through the same code as the panel, so a mark counts only if a person would really see it. */
export const gradeReading = (enquiry, raw) => {
  const reading = JSON.parse(raw);
  const lines = linesFromReading(enquiry.id, reading, CATALOGUE_CODES).map((row, index) => {
    const line = lineView(row);
    const item = CATALOGUE.find(({ code }) => code === line.catalogueCode);
    return { line, issues: lineIssues(line, item, { enquiryBody: enquiry.text, readItem: reading.items[index] }) };
  });
  const grades = enquiry.items.map((expected) => {
    const closest = takeClosest(lines, expected);
    return closest
      ? gradeLine(closest, expected, enquiry)
      : { values: comparedFields(expected).length, silent: [`brak pozycji ${expected.name ?? expected.code}`], untold: [], marked: [], needless: [] };
  });
  return {
    values: grades.reduce((sum, { values }) => sum + values, 0),
    silent: [...grades.flatMap(({ silent }) => silent), ...lines.map(({ line }) => `zbędna pozycja ${line.name}`)],
    untold: grades.flatMap(({ untold }) => untold),
    marked: grades.flatMap(({ marked }) => marked),
    needless: grades.flatMap(({ needless }) => needless),
  };
};
