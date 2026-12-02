import assert from 'node:assert/strict';
import test from 'node:test';
import { windowAppearance } from '../electron/windowAppearance.ts';

test('native window theme accepts only the two app themes', () => {
  for (const theme of ['light', 'dark']) assert.doesNotThrow(() => windowAppearance(theme));
  for (const input of [null, undefined, true, {}, '#000000', 'Dark']) assert.throws(() => windowAppearance(input));
});

test('the caption matches the title bar: pale mint in light, deep green in dark', () => {
  assert.deepEqual(windowAppearance('light').titleBarOverlay, { color: '#e4f1eb', symbolColor: '#23413a', height: 36 });
  assert.deepEqual(windowAppearance('dark').titleBarOverlay, { color: '#0a1916', symbolColor: '#e8eeec', height: 36 });
  assert.equal(windowAppearance('light').backgroundColor, '#ffffff');
  assert.equal(windowAppearance('dark').backgroundColor, '#1a1d21');
});

test('native caption uses the modal tint in light and dark and restores the normal colors after close', () => {
  // 35% of rgb(17 24 39) (modal.css backdrop) over each title bar colour and over its symbols.
  const tint = (hex, alpha = 0.35) => '#' + [1, 3, 5].map((at, index) => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) * (1 - alpha) + [17, 24, 39][index] * alpha;
    return Math.round(value).toString(16).padStart(2, '0');
  }).join('');
  for (const [theme, background, symbol] of [['light', '#e4f1eb', '#23413a'], ['dark', '#0a1916', '#e8eeec']]) {
    const normal = windowAppearance(theme);
    const dimmed = windowAppearance(theme, true);
    assert.deepEqual(dimmed.titleBarOverlay, { color: tint(background), symbolColor: tint(symbol), height: 36 });
    assert.equal(dimmed.backgroundColor, normal.backgroundColor);
    assert.deepEqual(windowAppearance(theme, false), normal);
  }
});
