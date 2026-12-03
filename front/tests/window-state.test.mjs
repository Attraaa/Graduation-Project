import assert from 'node:assert/strict';
import test from 'node:test';
import { parseWindowState, windowBounds } from '../electron/windowState.ts';

const area = { x: 0, y: 0, width: 1920, height: 1040 };

test('the first run opens a 1100×800 window in the middle of the work area', () => {
  assert.deepEqual(windowBounds(null, area), { x: 410, y: 120, width: 1100, height: 800 });
  // A screen smaller than that gets its whole work area.
  assert.deepEqual(windowBounds(null, { x: 0, y: 0, width: 1024, height: 728 }), { x: 0, y: 0, width: 1024, height: 728 });
});

test('a saved window reopens where it was, moved and shrunk onto the screen it now falls on', () => {
  const saved = { x: 200, y: 150, width: 1300, height: 860 };
  assert.deepEqual(windowBounds(saved, area), saved);
  // The monitor it was on is gone, so the nearest work area takes it.
  assert.deepEqual(windowBounds({ x: 2400, y: 100, width: 1300, height: 860 }, area), { x: 620, y: 100, width: 1300, height: 860 });
  // A lower resolution: never larger than the work area.
  assert.deepEqual(windowBounds({ x: -50, y: -20, width: 2560, height: 1400 }, area), { x: 0, y: 0, width: 1920, height: 1040 });
  // A monitor to the left of the primary one has negative coordinates and keeps them.
  const left = { x: -1920, y: 0, width: 1920, height: 1040 };
  assert.deepEqual(windowBounds({ x: -1500, y: 100, width: 1100, height: 800 }, left), { x: -1500, y: 100, width: 1100, height: 800 });
});

test('only a complete saved state is used', () => {
  const bounds = { x: 10, y: 20, width: 1200, height: 900 };
  assert.deepEqual(parseWindowState({ bounds, maximized: true }), { bounds, maximized: true });
  assert.deepEqual(parseWindowState({ bounds: { x: 10.4, y: 19.6, width: 1200.2, height: 899.5 }, maximized: false }), { bounds, maximized: false });
  for (const value of [null, undefined, 'x', 3, {}, { bounds }, { maximized: true }, { bounds: { ...bounds, width: 'wide' }, maximized: false },
    { bounds: { ...bounds, height: 0 }, maximized: false }, { bounds: { ...bounds, x: Number.NaN }, maximized: true }, { bounds, maximized: 'yes' }]) {
    assert.equal(parseWindowState(value), null);
  }
});
