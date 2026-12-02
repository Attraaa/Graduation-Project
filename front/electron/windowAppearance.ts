// Keep native caption colors aligned with src/styles/tokens.css: the title bar is the sidebar colour (--color-titlebar):
// pale mint with dark symbols in the light theme, deep green with light symbols in the dark theme (pastel 2026-12-02).
export function windowAppearance(theme: unknown, dimmed = false) {
  if (theme !== 'light' && theme !== 'dark') throw new Error('잘못된 창 테마입니다.')
  const dark = theme === 'dark';
  return {
    backgroundColor: dark ? '#1a1d21' : '#ffffff',
    titleBarOverlay: {
      // Equivalent to modal.css's 35% backdrop (rgb 17 24 39) over the normal caption colors.
      color: dimmed ? (dark ? '#0c191c' : '#9aa5a6') : (dark ? '#0a1916' : '#e4f1eb'),
      symbolColor: dimmed ? (dark ? '#9da3a7' : '#1d3333') : (dark ? '#e8eeec' : '#23413a'),
      height: 36,
    },
  }
}
