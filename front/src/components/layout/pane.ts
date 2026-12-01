import { useCallback, useRef, useState } from 'react';
import { readPreference, writePreference } from '../../utils/localPreferences';

/** The body keeps at least this width beside an inline pane; below it the pane opens over the body. */
export const MIN_BODY_PX = 480;
export type PaneSize = 'normal' | 'wide';
export const paneWidth = (size: PaneSize, pageWidth: number) => (size === 'wide' ? 380 : 300) + (pageWidth >= 1150 ? 40 : 0);

export interface PaneState {
  open: boolean;
  overlay: boolean;
  /** The page width last measured, for the pane's own width. */
  width: number;
  show: () => void;
  hide: () => void;
  toggle: () => void;
  /** Called by Page with its width: before the first paint and on every resize. */
  measure: (pageWidth: number, size: PaneSize) => void;
}

/**
 * Open or closed right pane per screen (2026-12-01 decision). Beside the body the choice is kept on this device
 * (`postureAI.pane.<screen>`); in a narrow window the pane opens over the body and starts closed every time.
 */
export function usePane(screen: string): PaneState {
  const key = `postureAI.pane.${screen}`;
  const [overlay, setOverlay] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [width, setWidth] = useState(0);
  const [kept, setKept] = useState(() => readPreference(key) !== 'closed');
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
  const open = overlay ? drawer : kept;
  const show = useCallback(() => set(true), [set]);
  const hide = useCallback(() => set(false), [set]);
  const toggle = useCallback(() => set(!open), [set, open]);
  return { open, overlay, width, show, hide, toggle, measure };
}
