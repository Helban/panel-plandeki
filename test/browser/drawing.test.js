import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { openPanelBeforeEach } from './panel.js';

const panel = openPanelBeforeEach();
let page;
beforeEach(async () => {
  ({ page } = panel);
  await page.click('#read-enquiry');
  await page.waitForSelector('.drawing');
});

const drawingOf = (lineId) => page.locator(`#${lineId} .drawing`).evaluate((picture) => {
  const HALF_A_PIXEL = 0.5;
  const sheet = picture.querySelector('polygon');
  const { width, height } = sheet.getBBox();
  return {
    name: picture.getAttribute('aria-label'),
    labels: [...picture.querySelectorAll('text')].map((label) => label.textContent),
    ratio: width / height,
    corners: sheet.points.length,
    fill: sheet.getAttribute('fill'),
    // Every edge has two dotted lines, one over the other: the dark ring and the hole.
    eyeletGaps: [...picture.querySelectorAll('[stroke-linecap=round]')].map((line) =>
      Math.round(line.getTotalLength() / Number(line.getAttribute('stroke-dasharray').split(' ')[1]))),
    shapes: picture.querySelectorAll('*').length,
    cutLabels: [...picture.querySelectorAll('text')].filter((label) => {
      const [text, frame] = [label.getBoundingClientRect(), picture.getBoundingClientRect()];
      const overhangs = [frame.top - text.top, text.bottom - frame.bottom, frame.left - text.left, text.right - frame.right];
      return Math.max(...overhangs) > HALF_A_PIXEL;
    }).map((label) => label.textContent),
  };
});

const correct = async (field, typed) => {
  await page.fill(`#wiata-1-${field}`, typed);
  await Promise.all([page.waitForResponse('**/api/lines/**'), page.keyboard.press('Enter')]);
  await page.waitForFunction(([id, text]) => document.getElementById(id).defaultValue === text, [`wiata-1-${field}`, typed]);
};

test('a line is drawn in proportion, in its colour, with an eyelet every 50 cm', async () => {
  const picture = await drawingOf('wiata-1');
  assert.ok(Math.abs(picture.ratio - 4 / 3) < 0.01, String(picture.ratio));
  assert.deepEqual([picture.labels, picture.fill, picture.corners], [['4 m', '3 m'], '#87939c', 4]);
  assert.deepEqual(picture.eyeletGaps, [8, 8, 6, 6, 8, 8, 6, 6]);
});

test('an unknown height is a torn edge with a question mark, and choosing it closes the sheet', async () => {
  const torn = await drawingOf('wiata-2');
  assert.deepEqual(torn.labels, ['5 m', '?']);
  assert.ok(torn.corners > 4);
  assert.match(torn.name, /wysokość nieznana/);

  await page.click('#wiata-2-heightMm-3000');
  await page.waitForSelector('#prepare-quote');
  const whole = await drawingOf('wiata-2');
  assert.deepEqual([whole.labels, whole.corners], [['5 m', '3 m'], 4]);
  assert.ok(Math.abs(whole.ratio - 5 / 3) < 0.01);
});

test('a colour with no name of ours is an empty outline, not a guess', async () => {
  await page.route('**/api/panel', async (route) => {
    const reply = await route.fetch();
    const panelShown = await reply.json();
    const [first, second] = panelShown.enquiries[0].lines;
    [first.color, second.color] = ['seledynowy', 'Jasnoszary'];
    await route.fulfill({ response: reply, json: panelShown });
  });
  await page.reload();
  await page.waitForSelector('.drawing');
  const outlineOf = (lineId) => page.locator(`#${lineId} polygon`).evaluate((sheet) => [sheet.getAttribute('fill'), sheet.hasAttribute('stroke-dasharray')]);
  assert.deepEqual([await outlineOf('wiata-1'), await outlineOf('wiata-2')], [['#fff', true], ['#87939c', false]]);
});

test('a sheet with both sides unknown has no eyelets, because there is no scale to space them', async () => {
  const eyelets = await page.evaluate(async () => {
    const { drawing } = await import('/js/drawing.js');
    const line = { widthMm: null, heightMm: null, eyeletSpacingMm: 500, color: 'szary', item: { unit: 'm2' } };
    return drawing(line).querySelectorAll('[stroke-linecap=round]').length;
  });
  assert.equal(eyelets, 0);
});

test('eyelets nobody asked for are not drawn', async () => {
  assert.deepEqual((await drawingOf('wiata-2')).eyeletGaps, []);
});

test('a mistyped size gives a strip, not a frozen page', async () => {
  await correct('widthMm', '1000');
  const { shapes, eyeletGaps, labels, ratio } = await drawingOf('wiata-1');
  assert.ok(shapes < 40, String(shapes));
  assert.ok(ratio > 30, String(ratio));
  assert.deepEqual([labels[0], eyeletGaps], ['1000 m', []]);
});

test('the size of a flat or a narrow sheet is readable in full', async () => {
  await correct('heightMm', '0,5');
  assert.deepEqual((await drawingOf('wiata-1')).cutLabels, []);
  await correct('widthMm', '0,25');
  await correct('heightMm', '12,125');
  assert.deepEqual((await drawingOf('wiata-1')).cutLabels, []);
});

test('eyelets are on every edge or on none', async () => {
  await correct('widthMm', '12');
  assert.deepEqual((await drawingOf('wiata-1')).eyeletGaps, [24, 24, 6, 6, 24, 24, 6, 6]);
  await correct('widthMm', '40');
  assert.deepEqual((await drawingOf('wiata-1')).eyeletGaps, []);
});
