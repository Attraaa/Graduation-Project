import { useSyncExternalStore } from 'react';
import { readPreference, writePreference } from '../../utils/localPreferences';
import type { MonitoringMode } from '../session/modes';

/**
 * Home layout (2026-12-01 decision): one mode large ("하나씩 보기", the first choice) or both side by side ("나란히
 * 보기", 시안 27). The last choice is kept on this device. The large mode comes from the address (`?mode=`), else the
 * mode that is measuring.
 */
export type HomeLayout = 'focus' | 'split';
const KEY = 'postureAI.homeLayout';
let layout: HomeLayout = readPreference(KEY) === 'split' ? 'split' : 'focus';
const listeners = new Set<() => void>();

export function setHomeLayout(next: HomeLayout) {
  if (next === layout) return;
  layout = next;
  writePreference(KEY, next);
  listeners.forEach(listener => listener());
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useHomeLayout = () => useSyncExternalStore(subscribe, () => layout, () => layout);

const MODES: MonitoringMode[] = ['upper_body', 'keyboard'];
export function homeFocus(search: string, upperRunning: boolean, keyboardRunning: boolean): MonitoringMode {
  const requested = MODES.find(mode => mode === new URLSearchParams(search).get('mode'));
  return requested ?? (keyboardRunning && !upperRunning ? 'keyboard' : 'upper_body');
}
export const homePath = (mode: MonitoringMode) => `/dashboard?mode=${mode}`;

/**
 * The left column of 나란히 보기 stays where it was while the split is shown (2026-12-07): starting the mode on the right
 * no longer swaps the columns. It is taken from the address, else from the mode that was large when the split opened,
 * and let go when home goes back to 하나씩 보기.
 */
let splitLeft: MonitoringMode | null = null;
export function homeSplitLeft(layout: HomeLayout, search: string, focus: MonitoringMode): MonitoringMode {
  if (layout !== 'split') { splitLeft = null; return focus; }
  const requested = MODES.find(mode => mode === new URLSearchParams(search).get('mode'));
  splitLeft = requested ?? splitLeft ?? focus;
  return splitLeft;
}
