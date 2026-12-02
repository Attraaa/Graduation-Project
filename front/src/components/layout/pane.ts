import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { readPreference, writePreference } from '../../utils/localPreferences';

/** The body keeps at least this width beside an inline pane; below it the pane opens over the body. */
export const MIN_BODY_PX = 480;
/** 'monitor': the other measurement on the home screen (2026-12-02: 340/400 px, the 300/340 of 'normal' before). */
export type PaneSize = 'normal' | 'wide' | 'monitor';
export const paneWidth = (size: PaneSize, pageWidth: number) => {
  const large = pageWidth >= 1150;
  if (size === 'monitor') return large ? 400 : 340;
  return (size === 'wide' ? 380 : 300) + (large ? 40 : 0);
};

/**
 * A pane whose edge can be dragged (2026-12-02). It follows the pointer from PANE_MIN_PX and snaps like a magnet while
 * the button is still held: pushed past its narrowest to under PANE_CLOSE_PX it closes. On a screen with a wider layout
 * (`wide`, home: 나란히 보기) it snaps to that layout at about half the page (PANE_SNAP_PX before it, or where the body
 * would get narrower than MIN_BODY_PX) and goes no further; elsewhere it stops at half the page (통계·학습이력·AI 총평).
 * Pulled back PANE_PULL_PX past a snap point in the same drag, it lets go again.
 */
export const PANE_MIN_PX = 240;
export const PANE_CLOSE_PX = 180;
export const PANE_SNAP_PX = 40;
export const PANE_PULL_PX = 32;
export type PaneDock = 'closed' | 'pane' | 'wide';
export interface PaneLimits { base: number; min: number; max: number; wideAt: number }
export function paneLimits(size: PaneSize, pageWidth: number, wide = true): PaneLimits {
  const base = paneWidth(size, pageWidth), half = Math.round(pageWidth / 2);
  if (!wide) return { base, min: PANE_MIN_PX, max: Math.max(base, Math.min(half, pageWidth - MIN_BODY_PX)), wideAt: Infinity };
  const wideAt = Math.max(base + 24, Math.min(half - PANE_SNAP_PX, pageWidth - MIN_BODY_PX));
  return { base, min: PANE_MIN_PX, max: wideAt - 1, wideAt };
}
/** Where a drag now `current` goes when the pointer puts the edge `width` from the right: each snap is let go only PANE_PULL_PX past it. */
export function paneDock(current: PaneDock, width: number, limits: PaneLimits): PaneDock {
  if (width >= limits.wideAt - (current === 'wide' ? PANE_PULL_PX : 0)) return 'wide';
  return width < PANE_CLOSE_PX + (current === 'closed' ? PANE_PULL_PX : 0) ? 'closed' : 'pane';
}
export const clampPane = (width: number, limits: PaneLimits) => Math.min(limits.max, Math.max(limits.min, Math.round(width)));

/** The width of a pane while it is dragged. Page reads it with useSyncExternalStore, so a move redraws only the frame. */
export interface LiveWidth { get: () => number | null; subscribe: (listener: () => void) => () => void }
export interface PaneDrag { live: LiveWidth; wide: boolean; begin: (event: ReactPointerEvent<HTMLElement>, startWidth?: number) => void }

/**
 * Dragging a pane's edge, or the line that stands for it in the wider layout (home: the middle of 나란히 보기, where the
 * drag starts as 'wide'). The pointer is captured by the document, so one drag goes on while the layout changes under
 * it. `onDock` changes the screen when the drag crosses a snap point; `onEnd` keeps the width when it ends on the pane.
 * If the element that had focus went away with the layout, focus moves to the edge, the pane button or the first action.
 */
export function usePaneDrag(size: PaneSize, dock: PaneDock, onDock: (next: PaneDock, pageWidth: number) => void, onEnd: (width: number) => void,
  wide = true): PaneDrag {
  const [live] = useState(() => {
    let value: number | null = null;
    const listeners = new Set<() => void>();
    return {
      get: () => value,
      set: (next: number | null) => { if (next !== value) { value = next; listeners.forEach(listener => listener()); } },
      subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    };
  });
  const latest = useRef({ dock, onDock, onEnd });
  useLayoutEffect(() => { latest.current = { dock, onDock, onEnd }; });
  const begin = useCallback((event: ReactPointerEvent<HTMLElement>, startWidth?: number) => {
    const page = event.currentTarget.closest<HTMLElement>('.page');
    if (event.button !== 0 || !page) return;
    event.preventDefault();
    const owner = event.currentTarget, box = page.getBoundingClientRect(), limits = paneLimits(size, box.width, wide);
    const { pointerId, clientX: startX } = event, from = startWidth ?? box.right - startX, root = document.documentElement;
    let state = latest.current.dock, width = from, moved = false;
    try { root.setPointerCapture(pointerId); } catch { /* the window still gets the moves */ }
    root.dataset.paneDrag = '';
    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointerId || (!moved && Math.abs(next.clientX - startX) < 4)) return;
      moved = true;
      const raw = from + startX - next.clientX, dock = paneDock(state, raw, limits);
      if (dock !== state) { state = dock; latest.current.onDock(dock, box.width); }
      width = clampPane(raw, limits);
      live.set(state === 'pane' ? width : null);
    };
    const end = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      delete root.dataset.paneDrag;
      if (moved && state === 'pane') latest.current.onEnd(width);
      live.set(null);
      if (owner.isConnected || document.activeElement !== document.body) return;
      requestAnimationFrame(() => page.querySelector<HTMLElement>(state === 'pane' ? '.pane-edge'
        : state === 'closed' ? '.page-actions button[aria-expanded]' : '.page-actions button')?.focus());
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }, [size, live, wide]);
  return { live, wide, begin };
}

/** The drag of a pane on a screen without a wider layout (통계·학습이력·AI 총평): it resizes and closes, as on home. */
export function usePaneResize(pane: PaneState, size: PaneSize): PaneDrag {
  return usePaneDrag(size, pane.open ? 'pane' : 'closed', (next, pageWidth) => {
    pane.measure(pageWidth, size);
    if (next === 'closed') pane.hide(); else pane.show();
  }, pane.resize, false);
}

export interface PaneState {
  open: boolean;
  overlay: boolean;
  /** The page width last measured, for the pane's own width. */
  width: number;
  /** The width the pane was dragged to (resizable panes), kept on this device; null: the default width. */
  custom: number | null;
  show: () => void;
  hide: () => void;
  toggle: () => void;
  resize: (width: number) => void;
  /** Called by Page with its width: before the first paint and on every resize. */
  measure: (pageWidth: number, size: PaneSize) => void;
}

/**
 * Open or closed right pane per screen (2026-12-01 decision). Beside the body the choice is kept on this device
 * (`postureAI.pane.<screen>`, a dragged width in `postureAI.pane.<screen>.width`); in a narrow window the pane opens over
 * the body and starts closed every time.
 */
export function usePane(screen: string): PaneState {
  const key = `postureAI.pane.${screen}`;
  const [overlay, setOverlay] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [width, setWidth] = useState(0);
  const [kept, setKept] = useState(() => readPreference(key) !== 'closed');
  const [custom, setCustom] = useState(() => { const dragged = Number(readPreference(`${key}.width`)); return dragged > 0 ? dragged : null; });
  const overlayNow = useRef(false);
  const set = useCallback((next: boolean) => {
    if (overlayNow.current) { setDrawer(next); return; }
    setKept(next);
    writePreference(key, next ? 'open' : 'closed');
  }, [key]);
  const measure = useCallback((pageWidth: number, size: PaneSize) => {
    setWidth(pageWidth);
    const next = pageWidth - paneWidth(size, pageWidth) < MIN_BODY_PX;
    if (overlayNow.current === next) return;
    overlayNow.current = next;
    setOverlay(next);
    setDrawer(false);
  }, []);
  const resize = useCallback((next: number) => { setCustom(next); writePreference(`${key}.width`, String(next)); }, [key]);
  const open = overlay ? drawer : kept;
  const show = useCallback(() => set(true), [set]);
  const hide = useCallback(() => set(false), [set]);
  const toggle = useCallback(() => set(!open), [set, open]);
  return { open, overlay, width, custom, show, hide, toggle, resize, measure };
}
