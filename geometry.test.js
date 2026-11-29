import test from 'node:test';
import assert from 'node:assert/strict';
import { clippedArea, makeLayout, polygonArea, rectangleFromMeters, resizeRectangleCorner, validateRoom } from './geometry.js';

const rect = [
  { x: 1000, y: 1000 }, { x: 5000, y: 1000 },
  { x: 5000, y: 3000 }, { x: 1000, y: 3000 }
];
const lshape = [
  { x: 1000, y: 1000 }, { x: 5000, y: 1000 },
  { x: 5000, y: 2500 }, { x: 3000, y: 2500 },
  { x: 3000, y: 4000 }, { x: 1000, y: 4000 }
];

test('polygon area and self-intersection validation', () => {
  assert.equal(polygonArea(rect), 8_000_000);
  assert.equal(polygonArea(lshape), 9_000_000);
  assert.equal(validateRoom(lshape), null);
  assert.match(validateRoom([
    {x:1000,y:1000},{x:3000,y:3000},{x:1000,y:3000},{x:3000,y:1000}
  ]), /相交/);
});

test('meter dimensions generate a centered rectangular room', () => {
  const points = rectangleFromMeters(4.35, 3.2);
  assert.equal(points[1].x - points[0].x, 4350);
  assert.equal(points[3].y - points[0].y, 3200);
  assert.equal(polygonArea(points), 13_920_000);
  assert.equal(validateRoom(points), null);
  assert.throws(() => rectangleFromMeters(8, 2), /矩形长/);
  assert.throws(() => rectangleFromMeters(4, 0), /矩形长/);
  assert.throws(() => rectangleFromMeters('', 2), /矩形长/);
});

test('dragging a rectangle corner preserves its shape and dimensions', () => {
  const initial = rectangleFromMeters(4.4, 3.2);
  const moved = resizeRectangleCorner(initial, 2, { x: 7000, y: 4900 });
  assert.equal(moved[0].x, initial[0].x);
  assert.equal(moved[0].y, initial[0].y);
  assert.equal(moved[1].x, moved[2].x);
  assert.equal(moved[2].y, moved[3].y);
  assert.equal(validateRoom(moved), null);
  const bounded = resizeRectangleCorner(initial, 0, { x: 9000, y: 9000 });
  assert.equal(bounded[1].x - bounded[0].x, 400);
  assert.equal(bounded[3].y - bounded[0].y, 400);
});

test('room clipped with single board', () => {
  assert.equal(clippedArea(rect, { x: 4500, y: 2500, w: 1000, h: 1000 }), 250000);
  assert.equal(clippedArea(rect, { x: 5500, y: 2500, w: 1000, h: 1000 }), 0);
  assert.equal(clippedArea(lshape, { x: 2500, y: 2000, w: 2000, h: 2000 }), 1_750_000);
});

test('three patterns and two directions cover rectangular room', () => {
  for (const pattern of ['straight', 'half', 'third']) {
    for (const direction of ['horizontal', 'vertical']) {
      const result = makeLayout(rect, 1200, 180, pattern, direction);
      const covered = result.panels.reduce((sum, p) => sum + clippedArea(rect, p), 0);
      assert.ok(Math.abs(covered - polygonArea(rect)) < 0.01, `${pattern}/${direction} missing area`);
      assert.ok(result.panels.length > 0);
      assert.ok(result.clippedCount > 0);
    }
  }
});

test('L-shaped room is fully covered without spill counting', () => {
  const result = makeLayout(lshape, 1200, 200, 'half', 'horizontal');
  const covered = result.panels.reduce((sum, p) => sum + clippedArea(lshape, p), 0);
  assert.ok(Math.abs(covered - polygonArea(lshape)) < 0.01);
});

test('invalid input does not create misleading preview', () => {
  assert.throws(() => makeLayout(rect, 0, 180, 'half', 'horizontal'), /板长/);
  assert.throws(() => makeLayout(rect, 1200, 180, 'fishbone', 'horizontal'), /未知铺装/);
});
