// Keep native caption colors aligned with src/styles/tokens.css: the title bar is the sidebar's deep green in both
// themes (--color-titlebar, Slack layout 2026-12-01), so the caption symbols are light in both.
export function windowAppearance(theme: unknown, dimmed = false) {
  if (theme !== 'light' && theme !== 'dark') throw new Error('잘못된 창 테마입니다.')
  const dark = theme === 'dark';
  return {
    backgroundColor: dark ? '#1a1d21' : '#ffffff',
    titleBarOverlay: {
      // Equivalent to modal.css's 35% backdrop (rgb 17 24 39) over the normal caption colors.
      color: dimmed ? (dark ? '#0c191c' : '#0e2425') : (dark ? '#0a1916' : '#0d2b24'),
      symbolColor: dimmed ? '#9da3a7' : '#e8eeec',
      height: 36,
    },
  }
}
