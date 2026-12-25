import { answersTo } from './answers.js';
import { element } from './dom.js';
import texts from './texts/pl.js';

export const fieldId = (line, field) => `${line.id}-${field}`;

export const issueId = (line, field) => `${fieldId(line, field)}-issue`;

const answerButton = (line, field, { key, label, name = label, value }, onCorrect) => {
  const button = element('button', { type: 'button', id: `${fieldId(line, field)}-${key}` }, label);
  button.setAttribute('aria-label', name);
  button.addEventListener('click', () => onCorrect(line.id, field, value));
  return button;
};

const row = (line, field, { sentence, className = 'issue' }, buttons) => {
  const answers = element('div', { className: 'choices' }, ...buttons);
  return element(
    'div',
    { className: 'issue-row' },
    element('span', { className, id: issueId(line, field) }, sentence),
    ...(buttons.length > 0 ? [answers] : []),
  );
};

/** What the client wrote, or our own words for a bare number of pieces. */
const wordsOf = (field, { text, value }) => (field === 'quantity' && value !== null ? `${value} ${texts.units.piece}` : text);

/**
 * The message and the document side by side. Both stay after one of them has been chosen, so that the choice can be seen and
 * changed. A value the code cannot use stands there too, but without a button. A document that came alone can only differ
 * from itself.
 */
const differenceRow = (line, { field, isOpen, ...sources }, { hasMessage, onCorrect }) => {
  const values = ['message', 'document'].map((source) => {
    const { value } = sources[source];
    const label = texts.documents.valueIn[hasMessage ? source : 'document'](wordsOf(field, sources[source]));
    if (value === null) return element('span', { className: 'stated' }, label);
    const button = answerButton(line, field, { key: source, label, value }, onCorrect);
    button.setAttribute('aria-pressed', String(value === line[field]));
    return button;
  });
  const subject = texts.subjects[field];
  const difference = row(line, field, isOpen
    ? { sentence: hasMessage ? texts.issues.difference(subject) : texts.documents.twoValues(subject) }
    : { sentence: texts.documents.settled(subject), className: 'soft' }, values);
  difference.classList.add('is-difference');
  return difference;
};

export const issueRow = (line, issue, { hasMessage, onCorrect }) => {
  if (issue.kind === 'difference') return differenceRow(line, issue, { hasMessage, onCorrect });
  const { kind, field, stated } = issue;
  return row(line, field, { sentence: texts.issues[kind](texts.subjects[field], stated) }, answersTo(issue).map((answer) => answerButton(line, field, answer, onCorrect)));
};
