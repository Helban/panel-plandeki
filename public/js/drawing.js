import { formatMetres } from './format.js';
import texts from './texts/pl.js';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

// Everything below is in pixels of a drawing WIDTH wide; the style sheet may show it larger.
const WIDTH = 140;
const MARGIN = { top: 27, right: 5, bottom: 5, left: 30 };
const MAX_SHEET = { width: WIDTH - MARGIN.left - MARGIN.right, height: 96 };
const MIN_SHEET_SIDE = 3;
const SIZE_LINE_DISTANCE = 8;
const EYELET_INSET = 3;
const SEAM_INSET = 7;
const EYELET_SIZE = 3.4;
const MIN_EYELET_GAP = 2;
const LABEL_CHARACTER = 7.6;
const TEETH = 8;
const TOOTH_DEPTH = 5;

// A side nobody knows yet is drawn shorter than the known one, with a torn edge.
const UNKNOWN_SIDE_RATIO = 0.55;

const INK = '#1a2733';
const WARNING = '#a5330a';

// Matched by a part of the word: "szare" and "jasnoszary" are both grey.
const COLORS = [
  ['przezrocz', '#d3e7f0'],
  ['bezbarw', '#d3e7f0'],
  ['szar', '#87939c'],
  ['srebr', '#b9c1c8'],
  ['grafit', '#4b545c'],
  ['granat', '#25407a'],
  ['niebiesk', '#2f74c0'],
  ['błękit', '#6aaede'],
  ['zielon', '#2f7d4a'],
  ['czerw', '#bf2f2a'],
  ['bordo', '#7c2233'],
  ['pomarańcz', '#e2761b'],
  ['żółt', '#f0c22e'],
  ['brąz', '#7a5236'],
  ['beż', '#d8c7a4'],
  ['biał', '#f6f8fa'],
  ['czarn', '#2a2f34'],
  ['fiolet', '#6b4a94'],
  ['róż', '#d97f9f'],
];

const svg = (tag, attributes, ...children) => {
  const node = document.createElementNS(SVG_NAMESPACE, tag);
  for (const [name, setting] of Object.entries(attributes)) node.setAttribute(name, setting);
  node.append(...children);
  return node;
};

const colorOf = (name) => {
  const spoken = name.trim().toLowerCase();
  return COLORS.find(([part]) => spoken.includes(part))?.[1] ?? null;
};

/** Both sides in one scale, so a wrong size is visible as a wrong shape. */
export const sheetSize = ({ widthMm, heightMm }) => {
  const width = widthMm ?? (heightMm ?? 1) * (heightMm === null ? 1 : UNKNOWN_SIDE_RATIO);
  const height = heightMm ?? width * UNKNOWN_SIDE_RATIO;
  const scale = Math.min(MAX_SHEET.width / width, MAX_SHEET.height / height);
  return {
    width: Math.max(width * scale, MIN_SHEET_SIDE),
    height: Math.max(height * scale, MIN_SHEET_SIDE),
    scale,
  };
};

/** Teeth from one corner to the other; `inward` points into the sheet. */
const tornEdge = ([fromX, fromY], [toX, toY], [inwardX, inwardY]) =>
  Array.from({ length: TEETH - 1 }, (_, index) => {
    const part = (index + 1) / TEETH;
    const depth = index % 2 === 0 ? TOOTH_DEPTH : 0;
    return [fromX + (toX - fromX) * part + inwardX * depth, fromY + (toY - fromY) * part + inwardY * depth];
  });

const outline = ({ width, height }, line) => {
  const corners = { topRight: [width, 0], bottomRight: [width, height], bottomLeft: [0, height] };
  return [
    [0, 0],
    corners.topRight,
    ...(line.widthMm === null ? tornEdge(corners.topRight, corners.bottomRight, [-1, 0]) : []),
    corners.bottomRight,
    ...(line.heightMm === null ? tornEdge(corners.bottomRight, corners.bottomLeft, [0, -1]) : []),
    corners.bottomLeft,
  ].map((point) => point.join(',')).join(' ');
};

/** The finished edges, as straight runs parallel to the border: a torn side has no hem and no eyelets. */
const finishedEdges = ({ width, height }, line, inset) => {
  const right = width - (line.widthMm === null ? 2 * TOOTH_DEPTH : inset);
  const bottom = height - (line.heightMm === null ? 2 * TOOTH_DEPTH : inset);
  if (right <= inset || bottom <= inset) return [];
  return [
    { x1: inset, y1: inset, x2: right, y2: inset, sideMm: line.widthMm, length: right - inset },
    { x1: inset, y1: inset, x2: inset, y2: bottom, sideMm: line.heightMm, length: bottom - inset },
    ...(line.heightMm === null ? [] : [{ x1: inset, y1: bottom, x2: right, y2: bottom, sideMm: line.widthMm, length: right - inset }]),
    ...(line.widthMm === null ? [] : [{ x1: right, y1: inset, x2: right, y2: bottom, sideMm: line.heightMm, length: bottom - inset }]),
  ];
};

const seam = (sheet, line) =>
  finishedEdges(sheet, line, SEAM_INSET).map(({ x1, y1, x2, y2 }) =>
    svg('line', { x1, y1, x2, y2, stroke: '#fff', 'stroke-opacity': 0.55, 'stroke-dasharray': '3 2' }));

const eyeletGap = ({ sideMm, length }, spacingMm, scale) => {
  if (sideMm === null) return spacingMm * scale;
  return length / Math.max(Math.round(sideMm / spacingMm), 1);
};

/**
 * Eyelets are dots of a dotted line, not separate shapes: a mistyped size could ask for a million of them.
 * Where they would run into each other on one edge, the sheet gets none at all: eyelets on some edges only
 * would look like an order for just those.
 */
const eyelets = (sheet, line) => {
  const isScaleKnown = line.widthMm !== null || line.heightMm !== null;
  if (line.eyeletSpacingMm === null || !isScaleKnown) return [];
  const edges = finishedEdges(sheet, line, EYELET_INSET)
    .map((edge) => ({ ...edge, gap: eyeletGap(edge, line.eyeletSpacingMm, sheet.scale) }));
  const smallestGap = Math.min(...edges.map(({ gap }) => gap));
  if (smallestGap < MIN_EYELET_GAP) return [];

  const size = Math.min(EYELET_SIZE, smallestGap * 0.75);
  return edges.flatMap(({ x1, y1, x2, y2, gap }) => {
    // A hair shorter, or rounding could push the last dot past the corner.
    const dots = { x1, y1, x2, y2, 'stroke-linecap': 'round', 'stroke-dasharray': `0 ${gap * 0.999}` };
    return [
      svg('line', { ...dots, stroke: INK, 'stroke-width': size }),
      svg('line', { ...dots, stroke: '#fff', 'stroke-width': size / 2 }),
    ];
  });
};

const metresLabel = (sideMm) => (sideMm === null ? '?' : `${formatMetres(sideMm)} m`);

const sizeLine = ([x1, y1], [x2, y2], sideMm) => {
  const color = sideMm === null ? WARNING : INK;
  const isVertical = x1 === x2;
  const [middleX, middleY] = [(x1 + x2) / 2, (y1 + y2) / 2];
  const ticks = [[x1, y1], [x2, y2]].map(([x, y]) => svg('line', { x1: x - 3, y1: y + 3, x2: x + 3, y2: y - 3 }));
  // The question mark stands upright beside its line, a size runs along it.
  const isUpright = isVertical && sideMm === null;
  const isLongerThanLine = isVertical && metresLabel(sideMm).length * LABEL_CHARACTER > y2 - y1;
  const label = svg('text', {
    x: middleX - (isUpright ? 9 : 0),
    // Along a short side the label has to clear the ticks at both ends too.
    y: middleY + (isUpright ? 4.5 : isLongerThanLine ? -8 : -5),
    'text-anchor': 'middle',
    'font-size': 13,
    'font-weight': 650,
    fill: color,
    stroke: 'none',
    ...(isVertical && !isUpright && { transform: `rotate(-90 ${middleX} ${middleY})` }),
  }, metresLabel(sideMm));
  return svg(
    'g',
    { stroke: color },
    svg('line', { x1, y1, x2, y2, ...(sideMm === null && { 'stroke-dasharray': '4 3' }) }),
    ...ticks,
    label,
  );
};

/** A label running along a side shorter than itself sticks out above and below it. */
const labelOverhang = (sheet, sideMm) => Math.max((metresLabel(sideMm).length * LABEL_CHARACTER - sheet.height) / 2, 0);

/** One piece of the line, in the ordered colour, with its sizes. A thing sold by the piece, or with no known side, has no drawing. */
export const drawing = (line) => {
  const isFlat = line.item ? line.item.unit === 'm2' : line.widthMm !== null || line.heightMm !== null;
  if (!isFlat) return null;
  const sheet = sheetSize(line);
  const overhang = labelOverhang(sheet, line.heightMm);
  const [above, below] = [Math.max(MARGIN.top, overhang), Math.max(MARGIN.bottom, overhang)];
  const color = colorOf(line.color);
  const labels = [line.widthMm, line.heightMm].map((side) => (side === null ? null : `${formatMetres(side)} m`));
  return svg(
    'svg',
    {
      class: 'drawing',
      viewBox: `${-MARGIN.left} ${-above} ${WIDTH} ${above + sheet.height + below}`,
      role: 'img',
      'aria-label': texts.drawing(...labels),
    },
    svg('polygon', {
      points: outline(sheet, line),
      fill: color ?? '#fff',
      stroke: INK,
      'stroke-opacity': 0.45,
      'stroke-width': 0.75,
      // A colour we cannot name is an empty outline, not a guess.
      ...(!color && { 'stroke-dasharray': '4 3', 'stroke-opacity': 1 }),
    }),
    ...seam(sheet, line),
    ...eyelets(sheet, line),
    sizeLine([0, -SIZE_LINE_DISTANCE], [sheet.width, -SIZE_LINE_DISTANCE], line.widthMm),
    sizeLine([-SIZE_LINE_DISTANCE, 0], [-SIZE_LINE_DISTANCE, sheet.height], line.heightMm),
  );
};
