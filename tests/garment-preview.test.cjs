const { test } = require('node:test');
const assert = require('node:assert/strict');
const { frame } = require('../src/scripts/garment-preview.js');

test('the complete piece fits with proportional padding despite negative/large offsets', () => {
  for (const bounds of [
    { x: -250, y: 1900, width: 410, height: 670 },
    { x: 1.2, y: -2000, width: 0.04, height: 0.07 }
  ]) {
    const original = { ...bounds };
    const fitted = frame(bounds, 0.16, true);
    const [x, y, w, h] = fitted.viewBox.split(' ').map(Number);
    assert.ok(x < bounds.x && y < bounds.y);
    assert.ok(x + w > bounds.x + bounds.width && y + h > bounds.y + bounds.height);
    assert.ok(Math.abs(w / h - bounds.width / bounds.height) < 1e-10);
    assert.deepEqual(bounds, original, 'display framing must not scale physical geometry');
  }
});

test('reflection around the piece centre preserves its bounds and only reverses vertical orientation', () => {
  const bounds = { x: -12, y: 700, width: 300, height: 900 };
  assert.equal(frame(bounds, 0.16, true).transform, 'translate(0 2300) scale(1 -1)');
  const mirror = y => 2300 - y;
  assert.equal(mirror(bounds.y), bounds.y + bounds.height);
  assert.equal(mirror(bounds.y + bounds.height), bounds.y);
  assert.equal(frame(bounds, 0.16, false).transform, '', 'source SVG transforms retain their orientation');
});

test('invalid/empty geometry has no fabricated preview bounds', () => {
  assert.equal(frame({ x: 0, y: 0, width: 0, height: 20 }), null);
  assert.equal(frame({ x: 0, y: 0, width: NaN, height: 20 }), null);
});
