import test from 'node:test';
import assert from 'node:assert/strict';
import { clippedArea, makeLayout, polygonArea, validateRoom } from './geometry.js';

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
