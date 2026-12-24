import { answersTo } from './answers.js';
import { element } from './dom.js';
import { formatMetres, formatMoney, parseMetres, parseWholeNumber } from './format.js';
import { lineDescription } from './line-description.js';
import { numberField } from './number-field.js';
import texts from './texts/pl.js';

const SIDES = ['widthMm', 'heightMm'];

const fieldId = (line, field) => `${line.id}-${field}`;

const issueId = (line, field) => `${fieldId(line, field)}-issue`;

/** Takes the person to the first thing that keeps the enquiry without a price. */
export const showFirstMissing = (lines) => {
  const line = lines.find(({ price }) => !price);
  const { field } = line.issues.find(({ blocking }) => blocking);
  const issueRow = document.getElementById(issueId(line, field)).parentElement;
  document.getElementById(line.id).scrollIntoView({ block: 'end' });
  // The ready choices first: the field itself would bring up the keyboard of a phone, right over them.
  (issueRow.querySelector('button') ?? document.getElementById(fieldId(line, field)))?.focus({ preventScroll: true });
};

const correctionField = (line, field, onCorrect) => {
  const isSide = SIDES.includes(field);
  return numberField({
    id: fieldId(line, field),
    label: texts.fields[field],
    name: texts.fieldOfLine(texts.fields[field], line.position),
    describedBy: line.issues.some((issue) => issue.field === field) ? issueId(line, field) : null,
    unit: isSide ? texts.units.metre : null,
    saved: line[field],
    format: isSide ? formatMetres : String,
    parse: isSide ? parseMetres : parseWholeNumber,
    invalidText: isSide ? texts.invalidMetres : texts.invalidQuantity,
    onSave: (value) => onCorrect(line.id, field, value),
  });
};

const installationField = (line, onCorrect) => {
  const id = fieldId(line, 'installation');
  const { unknown, yes, no } = texts.installationChoices;
  const options = [
    ...(line.installation === null ? [element('option', { value: '', disabled: true, selected: true }, unknown)] : []),
    element('option', { value: 'yes', selected: line.installation === true }, yes),
    element('option', { value: 'no', selected: line.installation === false }, no),
  ];
  const choice = element('select', { id }, ...options);
  choice.setAttribute('aria-label', texts.fieldOfLine(texts.installation, line.position));
  if (line.installation === null) choice.setAttribute('aria-describedby', issueId(line, 'installation'));
  choice.addEventListener('change', () => onCorrect(line.id, 'installation', choice.value === 'yes'));
  return element(
    'div',
    { className: line.installation === null ? 'field is-missing' : 'field' },
    element('label', { htmlFor: id }, texts.installation),
    element('span', { className: 'with-unit' }, choice),
  );
};

const netAmount = (line) =>
  element(
    'div',
    { className: 'net' },
    element('span', { className: 'field-name' }, texts.net),
    element('span', { className: line.price ? 'amount' : 'amount soft' }, line.price ? formatMoney(line.price.net) : texts.noPrice),
  );

const issueRow = (line, issue, onCorrect) => {
  const { kind, field, stated } = issue;
  const answers = answersTo(issue).map(({ key, label, name, value }) => {
    const button = element('button', { type: 'button', id: `${fieldId(line, field)}-${key}` }, label);
    button.setAttribute('aria-label', name);
    button.addEventListener('click', () => onCorrect(line.id, field, value));
    return button;
  });
  return element(
    'div',
    { className: 'issue-row' },
    element('span', { className: 'issue', id: issueId(line, field) }, texts.issues[kind](texts.subjects[field], stated)),
    ...(answers.length > 0 ? [element('div', { className: 'choices' }, ...answers)] : []),
  );
};

const eyeletsNotSettled = (stated) => (stated ? texts.eyeletsWithoutUnit(stated) : texts.eyeletsNotGiven);

export const enquiryLine = (line, onCorrect) => {
  const item = element(
    'li',
    { className: 'enquiry-line', id: line.id },
    lineDescription(line, { source: line.sourceText, unknownEyelets: eyeletsNotSettled }),
    correctionField(line, 'quantity', onCorrect),
    correctionField(line, 'widthMm', onCorrect),
    correctionField(line, 'heightMm', onCorrect),
    installationField(line, onCorrect),
    netAmount(line),
  );
  if (line.issues.length > 0) {
    item.append(element('div', { className: 'issues' }, ...line.issues.map((issue) => issueRow(line, issue, onCorrect))));
  }
  return item;
};
