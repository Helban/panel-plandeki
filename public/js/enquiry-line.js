import { element } from './dom.js';
import { formatDecimal, formatMetres, formatMoney, formatSpacing, parseMetres, parseWholeNumber } from './format.js';
import { numberField } from './number-field.js';
import texts from './texts/pl.js';

const SQUARE_MILLIMETRES_IN_SQUARE_METRE = 1_000_000;
const COMMON_SIDES_MM = [2500, 3000, 3500];
const SIDES = ['widthMm', 'heightMm'];

const fieldId = (line, field) => `${line.id}-${field}`;

const issueId = (line, field) => `${fieldId(line, field)}-issue`;

const choiceId = (line, field, side) => `${fieldId(line, field)}-${side}`;

/** Takes the person to the first thing that keeps the enquiry without a price. */
export const showFirstMissing = (lines) => {
  const line = lines.find(({ price }) => !price);
  const { field } = line.issues.find(({ blocking }) => blocking);
  document.getElementById(line.id).scrollIntoView({ block: 'end' });
  // The ready choices first: the field itself would bring up the keyboard of a phone, right over them.
  const choice = document.getElementById(choiceId(line, field, COMMON_SIDES_MM[0]));
  (choice ?? document.getElementById(fieldId(line, field)))?.focus({ preventScroll: true });
};

const priceExplanation = (line) => {
  if (!line.price) return null;
  const isByArea = line.item.unit === 'm2';
  const amount = isByArea
    ? (line.quantity * line.widthMm * line.heightMm) / SQUARE_MILLIMETRES_IN_SQUARE_METRE
    : line.quantity;
  const material = texts.materialPrice({
    amount: formatDecimal(amount),
    unit: isByArea ? texts.units.m2 : texts.units.piece,
    price: formatMoney(line.item.priceNet),
  });
  const { installationNet } = line.price;
  if (!installationNet) return material;
  const perPiece = formatMoney(installationNet / line.quantity);
  return `${material}, ${texts.installationPrice({ quantity: line.quantity, price: perPiece })}`;
};

const description = (line) => {
  const eyelets = texts.eyelets(line.eyeletSpacingMm && formatSpacing(line.eyeletSpacingMm));
  const explanation = priceExplanation(line);
  return element(
    'div',
    { className: 'what' },
    element('p', { className: 'name' }, line.item?.name ?? line.name),
    element('p', {}, [line.color && texts.color(line.color), eyelets].filter(Boolean).join(', ')),
    element('blockquote', { className: 'soft' }, `„${line.sourceText}”`),
    ...(explanation ? [element('p', { className: 'soft' }, explanation)] : []),
  );
};

const correctionField = (line, field, onCorrect) => {
  const isSide = SIDES.includes(field);
  return numberField({
    id: fieldId(line, field),
    label: texts.fields[field],
    name: texts.fieldOfLine(texts.fields[field], line.position),
    describedBy: line.issues.some((issue) => issue.field === field) ? issueId(line, field) : null,
    unit: isSide ? texts.units.metre : texts.units.piece,
    saved: line[field],
    format: isSide ? formatMetres : String,
    parse: isSide ? parseMetres : parseWholeNumber,
    invalidText: isSide ? texts.invalidMetres : texts.invalidQuantity,
    onSave: (value) => onCorrect(line.id, field, value),
  });
};

const installationField = (line, onCorrect) => {
  const id = fieldId(line, 'installation');
  const checkbox = element('input', { id, type: 'checkbox', checked: line.installation === true });
  checkbox.setAttribute('aria-label', texts.fieldOfLine(texts.installation, line.position));
  checkbox.addEventListener('change', () => onCorrect(line.id, 'installation', checkbox.checked));
  return element(
    'div',
    { className: 'field' },
    element('label', { htmlFor: id }, texts.installation),
    element('span', { className: 'checkbox' }, checkbox),
  );
};

const netAmount = (line) =>
  element(
    'div',
    { className: 'net' },
    element('span', { className: 'field-name' }, texts.net),
    element('span', { className: line.price ? 'amount' : 'amount soft' }, line.price ? formatMoney(line.price.net) : texts.noPrice),
  );

const sideChoices = (line, field, onCorrect) => {
  const choices = element('div', { className: 'choices' });
  for (const side of COMMON_SIDES_MM) {
    const button = element('button', { type: 'button', id: choiceId(line, field, side) }, `${formatMetres(side)} m`);
    button.setAttribute('aria-label', `${texts.fields[field]} ${formatMetres(side)} m`);
    button.addEventListener('click', () => onCorrect(line.id, field, side));
    choices.append(button);
  }
  return choices;
};

const issueRow = (line, { kind, field }, onCorrect) => {
  const row = element(
    'div',
    { className: 'issue-row' },
    element('span', { className: 'issue', id: issueId(line, field) }, texts.issues[kind](texts.subjects[field])),
  );
  if (kind === 'missing' && SIDES.includes(field)) row.append(sideChoices(line, field, onCorrect));
  return row;
};

export const enquiryLine = (line, onCorrect) => {
  const item = element(
    'li',
    { className: 'enquiry-line', id: line.id },
    description(line),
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
