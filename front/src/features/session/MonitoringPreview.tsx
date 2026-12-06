import { useEffect, useRef, type ReactNode } from 'react';
import { CameraOff, Pause } from 'lucide-react';
import { useMonitoring } from './monitoringContext';
import type { MonitoringMode } from './modes';

/** Copies the existing transformed frame/overlay. Navigation never requests a camera. children draw over the frame (guidance). */
export default function MonitoringPreview({ modeId, fitHeight = false, children }: { modeId: MonitoringMode; fitHeight?: boolean; children?: ReactNode }) {
  const all = useMonitoring();
  const session = modeId === 'upper_body' ? all.upper : all.keyboard;
  const { runtime } = session.camera;
  const { isRunning, isPaused } = session.controls;
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let frame = 0, last = 0, lastCopy = 0, copied = '';
    // Shown size in device pixels: a small side-panel preview no longer copies the full camera resolution.
    let shown = { width: 0, height: 0 };
    const element = canvas.current;
    const observer = typeof ResizeObserver === 'undefined' || !element ? null
      : new ResizeObserver(([entry]) => { shown = { width: entry.contentRect.width * devicePixelRatio, height: entry.contentRect.height * devicePixelRatio }; });
    if (element) observer?.observe(element);
    const draw = (now: number) => {
      const target = canvas.current, source = runtime.current.canvas, state = runtime.current;
      if (target && now - last >= 33) {
        const context = target.getContext('2d');
        if (source?.width && source.height) {
          // Copy a new camera frame; the overlay alone (skeleton, keys) refreshes at least every 250 ms.
          const key = `${state.frameGeneration}:${state.videoTime}:${source.width}:${source.height}:${shown.width}:${shown.height}`;
          if (key !== copied || now - lastCopy >= 250) {
            const scale = shown.width && shown.height ? Math.min(1, Math.min(shown.width / source.width, shown.height / source.height)) : 1;
            const width = Math.max(1, Math.round(source.width * scale)), height = Math.max(1, Math.round(source.height * scale));
            if (target.width !== width || target.height !== height) { target.width = width; target.height = height; }
            context?.drawImage(source, 0, 0, width, height);
            const overlay = state.overlay;
            if (overlay?.width) context?.drawImage(overlay, 0, 0, width, height);
            copied = key; lastCopy = now;
          }
        } else if (copied) { context?.clearRect(0, 0, target.width, target.height); copied = ''; }
        last = now;
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); observer?.disconnect(); };
  }, [runtime]);
  return <div className={`monitoring-preview relative min-h-0 w-full overflow-hidden bg-slate-950 ${fitHeight ? '' : 'aspect-video'}`}>
    <canvas ref={canvas} aria-label={`${modeId === 'upper_body' ? '상체' : '키보드'} 카메라 미리보기`} className="absolute inset-0 h-full w-full object-contain" />
    {!isRunning && <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-3 text-center text-sm text-slate-300"><CameraOff size={28} /><span>시작하면 카메라가 켜집니다</span></div>}
    {isRunning && isPaused && <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/60 text-sm font-bold text-white"><Pause size={24} />일시정지 · 마지막 화면</div>}
    {children}
  </div>;
}
