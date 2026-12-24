import { areaOf } from './area.js';

export const piecesOf = ({ lines }) => lines.reduce((sum, { quantity }) => sum + quantity, 0);

export const orderedArea = ({ lines }) => lines.reduce((sum, line) => sum + areaOf(line), 0);
