import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import MeasurementEndedDialog from './MeasurementEndedDialog';
import { MeasurementEndContext } from './measurementEndContext';
import { measurementSummary, type MeasurementSummary } from './measurementSummary';
import { useMonitoring } from './monitoringContext';
import { otherMode, statisticsTarget, type MonitoringMode } from './modes';

/**
 * One completion popup for every stop (2026-12-01): the home control bar, the other mode in the right pane, the
 * sidebar and the overlay mini bar. Focus goes back to the start button that replaced the stop button that was used.
 */
export default function MeasurementEndProvider({ children }: { children: ReactNode }) {
  const all = useMonitoring();
  const navigate = useNavigate();
  const latest = useRef(all);
  useLayoutEffect(() => { latest.current = all; });
  const [ended, setEnded] = useState<{ mode: MonitoringMode; summary: MeasurementSummary; region: HTMLElement | null } | null>(null);
  const end = useCallback((mode: MonitoringMode) => {
    const current = latest.current;
    const { controls } = mode === 'upper_body' ? current.upper : current.keyboard;
    if (!controls.getState().running) return;
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const region = active?.closest<HTMLElement>('[data-focus-region]') ?? null;
    setEnded({ mode, summary: measurementSummary(current, mode, controls.stop()), region });
  }, []);
  const remaining = ended?.mode === 'upper_body' ? all.keyboard.controls : all.upper.controls;
  return <MeasurementEndContext.Provider value={end}>
    {children}
    {ended && <MeasurementEndedDialog mode={ended.mode} summary={ended.summary}
      remaining={remaining.isRunning ? { mode: otherMode(ended.mode), paused: remaining.isPaused } : null}
      onClose={() => setEnded(null)}
      returnFocus={() => {
        const start = `[data-session-start="${ended.mode}"]:not(:disabled)`;
        return ended.region?.querySelector<HTMLElement>(start) ?? document.querySelector<HTMLElement>(`main ${start}`) ?? document.querySelector<HTMLElement>(start);
      }}
      onStatistics={() => { setEnded(null); navigate(statisticsTarget(ended.mode), { state: { focusStatisticsTab: true } }); }} />}
  </MeasurementEndContext.Provider>;
}
