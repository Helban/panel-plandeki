import { actionButton } from './action.js';
import { addressOf } from './address.js';
import { element } from './dom.js';
import texts from './texts/pl.js';

export const addLineButton = (enquiry, onAddLine) =>
  actionButton({ id: 'add-line', label: texts.addLine }, () => onAddLine(enquiry.id));

export const removeLineButton = (line, onRemoveLine) => {
  const button = actionButton({ id: `${line.id}-remove`, label: texts.removeLine }, () => onRemoveLine(line.id));
  button.setAttribute('aria-label', texts.removeLineOf(line.position));
  return button;
};

/** What the thing is in our catalogue. For a thing we do not sell nothing is picked: a guess would end up in the price. */
export const catalogueField = (line, catalogue, onMatchLine) => {
  const id = `${line.id}-catalogueCode`;
  const choice = element(
    'select',
    { id },
    ...(line.item ? [] : [element('option', { value: '', disabled: true, selected: true }, texts.chooseFromCatalogue)]),
    ...catalogue.map(({ code, name }) => element('option', { value: code, selected: code === line.catalogueCode }, name)),
  );
  choice.setAttribute('aria-label', texts.matchLine(line.position));
  choice.addEventListener('change', () => onMatchLine(line.id, choice.value));
  return element('span', { className: 'with-unit catalogue-choice' }, choice);
};

/** What the visitor has to know when nothing, or nothing of ours, came out of a message. */
export const readingNews = ({ itemsRead, readingProblem, lines }, sample) => {
  if (readingProblem) {
    return [element(
      'p',
      { id: 'reading-news', className: 'news' },
      texts.readingProblems[readingProblem],
      ...(sample ? [` ${texts.orSample} `, element('a', { href: addressOf.enquiry(sample.id) }, texts.toSample), '.'] : []),
    )];
  }
  if (itemsRead === 0 && lines.length === 0) return [element('p', { id: 'reading-news', className: 'news' }, texts.nothingFound)];
  if (lines.length > 0 && lines.every(({ item }) => !item)) return [element('p', { id: 'reading-news', className: 'news' }, texts.otherTrade)];
  return [];
};
