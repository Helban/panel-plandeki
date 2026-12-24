import { element } from './dom.js';

/**
 * How many things a heading is about. The space keeps the number apart from the words when they are
 * read aloud, and does not break, so the number never stands alone in the next line.
 */
export const countMark = (count) => ['\u00a0', element('span', { className: 'count' }, String(count))];
