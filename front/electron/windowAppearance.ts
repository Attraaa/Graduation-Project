// Keep native caption colors aligned with src/styles/tokens.css (--color-titlebar): white with dark symbols in the light
// theme, the page's dark grey with light symbols in the dark theme (2026-12-02; the sidebar's deep green before). The
// caption area is one pixel shorter than the 36 px title bar, so the bar's bottom line also runs under the buttons.
export function windowAppearance(theme: unknown, dimmed = false) {
  if (theme !== 'light' && theme !== 'dark') throw new Error('잘못된 창 테마입니다.')
  const dark = theme === 'dark';
  return {
    backgroundColor: dark ? '#1a1d21' : '#ffffff',
    titleBarOverlay: {
      // Equivalent to modal.css's 35% backdrop (rgb 17 24 39) over the normal caption colors.
      color: dimmed ? (dark ? '#171b23' : '#acaeb3') : (dark ? '#1a1d21' : '#ffffff'),
      symbolColor: dimmed ? (dark ? '#989ba1' : '#191b21') : (dark ? '#e1e2e3' : '#1d1c1d'),
      height: 35,
    },
  }
}
