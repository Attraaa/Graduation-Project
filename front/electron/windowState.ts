import type { Rectangle } from 'electron';

/**
 * The main window as it was when it was last closed (2026-12-03 decision): the first run opens a 1100×800 window, and
 * later runs reopen with the same position, size and maximized state. Saved in userData/main-window.json.
 */
export interface WindowState { bounds: Rectangle; maximized: boolean }

const FIRST_RUN = { width: 1100, height: 800 };

/** The saved state, or null for a first run, an unreadable file or anything else. */
export function parseWindowState(value: unknown): WindowState | null {
  if (!value || typeof value !== 'object') return null;
  const { bounds, maximized } = value as { bounds?: Record<string, unknown>; maximized?: unknown };
  if (typeof maximized !== 'boolean' || !bounds || typeof bounds !== 'object') return null;
  const [x, y, width, height] = (['x', 'y', 'width', 'height'] as const).map(key => bounds[key]);
  if (![x, y, width, height].every(Number.isFinite) || (width as number) <= 0 || (height as number) <= 0) return null;
  return { bounds: { x: Math.round(x as number), y: Math.round(y as number), width: Math.round(width as number), height: Math.round(height as number) }, maximized };
}

/**
 * Where the window opens: the saved normal bounds, or the first-run size centred in the work area, shrunk to the work
 * area and moved inside it (a monitor that was unplugged, a lower resolution or a taskbar that moved).
 */
export function windowBounds(saved: Rectangle | null, area: Rectangle): Rectangle {
  const wanted = saved ?? { ...FIRST_RUN, x: area.x + Math.round((area.width - FIRST_RUN.width) / 2), y: area.y + Math.round((area.height - FIRST_RUN.height) / 2) };
  const width = Math.min(wanted.width, area.width), height = Math.min(wanted.height, area.height);
  return {
    width, height,
    x: Math.max(area.x, Math.min(wanted.x, area.x + area.width - width)),
    y: Math.max(area.y, Math.min(wanted.y, area.y + area.height - height)),
  };
}
