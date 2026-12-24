import { element } from './dom.js';

/** How many things a heading is about. The space keeps the number apart from the words when they are read aloud. */
export const countMark = (count) => [' ', element('span', { className: 'count' }, String(count))];
