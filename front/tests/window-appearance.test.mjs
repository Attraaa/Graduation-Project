import assert from 'node:assert/strict';
import test from 'node:test';
import { windowAppearance } from '../electron/windowAppearance.ts';

test('native window theme accepts only the two app themes', () => {
  for (const theme of ['light', 'dark']) assert.doesNotThrow(() => windowAppearance(theme));
  for (const input of [null, undefined, true, {}, '#000000', 'Dark']) assert.throws(() => windowAppearance(input));
});

test('the caption matches the white title bar (dark grey in the dark theme) and leaves its bottom line visible', () => {
  assert.deepEqual(windowAppearance('light').titleBarOverlay, { color: '#ffffff', symbolColor: '#1d1c1d', height: 35 });
  assert.deepEqual(windowAppearance('dark').titleBarOverlay, { color: '#1a1d21', symbolColor: '#e1e2e3', height: 35 });
  assert.equal(windowAppearance('light').backgroundColor, '#ffffff');
  assert.equal(windowAppearance('dark').backgroundColor, '#1a1d21');
});

test('native caption uses the modal tint in light and dark and restores the normal colors after close', () => {
  // 35% of rgb(17 24 39) (modal.css backdrop) over each title bar colour and over its symbols.
  const tint = (hex, alpha = 0.35) => '#' + [1, 3, 5].map((at, index) => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) * (1 - alpha) + [17, 24, 39][index] * alpha;
    return Math.round(value).toString(16).padStart(2, '0');
  }).join('');
  for (const [theme, background, symbols] of [['light', '#ffffff', '#1d1c1d'], ['dark', '#1a1d21', '#e1e2e3']]) {
    const normal = windowAppearance(theme);
    const dimmed = windowAppearance(theme, true);
    assert.deepEqual(dimmed.titleBarOverlay, { color: tint(background), symbolColor: tint(symbols), height: 35 });
    assert.equal(dimmed.backgroundColor, normal.backgroundColor);
    assert.deepEqual(windowAppearance(theme, false), normal);
  }
});
