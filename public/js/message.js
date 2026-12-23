import { element } from './dom.js';

const placesOf = (body, fragments) => {
  const places = fragments
    .map((fragment) => ({ start: body.indexOf(fragment), fragment }))
    .filter(({ start, fragment }) => fragment && start >= 0)
    .toSorted((a, b) => a.start - b.start);
  return places.filter(({ start }, index) =>
    index === 0 || start >= places[index - 1].start + places[index - 1].fragment.length);
};

/** The client's words, with the ones a line was read from marked. */
export const message = (body, sourceTexts) => {
  const parts = [];
  let end = 0;
  for (const { start, fragment } of placesOf(body, sourceTexts)) {
    parts.push(body.slice(end, start), element('mark', {}, fragment));
    end = start + fragment.length;
  }
  return element('p', { className: 'message' }, ...parts, body.slice(end));
};
