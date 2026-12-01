import { Activity, Keyboard, RotateCcw, Settings2 } from 'lucide-react';
import type { ReactNode } from 'react';
import MonitoringPreview from '../session/MonitoringPreview';
import SessionActions from '../session/SessionActions';
import SessionStatus from '../session/SessionStatus';
import { useMonitoring } from '../session/monitoringContext';
import PostureMetrics from '../posture/PostureMetrics';
import CameraGuidance from '../posture/CameraGuidance';
import KeyboardGuidance from '../session/KeyboardGuidance';
import MetricTile from '../session/MetricTile';
import ScoreDial from '../session/ScoreDial';
import { keyboardSummary } from '../../../../database/keyboard';
import { liveAverage } from '../keyboard/liveScore';
import { modeName, type MonitoringMode } from '../session/modes';

type CardProps = { chart?: ReactNode; className?: string; onStop?: (mode: MonitoringMode) => void };

export const ModeIcon = ({ mode, size = 18 }: { mode: MonitoringMode; size?: number }) =>
  mode === 'upper_body' ? <Activity size={size} /> : <Keyboard size={size} />;

/** 상체: 목·좌우 균형 다이얼과 깜빡임 계기. 키보드: 최근 50회 평균 다이얼과 판정 가능 비율·판정한 입력. */
export function ModeMetrics({ mode }: { mode: MonitoringMode }) {
  const { upper, keyboard } = useMonitoring();
  if (mode === 'upper_body') return <PostureMetrics snapshot={upper.snapshot} eye={upper.eye.measurement} isRunning={upper.controls.isRunning} />;
  const totals = keyboardSummary(keyboard.snapshot.counts);
  // The average of the last 50 judged presses, not the score of a single press.
  const score = keyboard.controls.isRunning ? liveAverage(keyboard.snapshot.scores) : null;
  return <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] items-start gap-2">
    <ScoreDial label="현재 점수" value={score} strokeClass="stroke-mode-keyboard" />
    <div className="flex min-h-[var(--monitor-meter-size,6.5rem)] flex-col justify-center gap-1 border-l border-border pl-4">
      <MetricTile label="판정 가능 비율" value={totals.coverage === null ? null : totals.coverage.toFixed(1)} unit="%" />
      <MetricTile label="판정한 입력" value={String(totals.valid)} unit="회" />
    </div>
  </div>;
}

/** 상체 기준 다시 잡기 / 키보드 위치 다시 잡기, while the mode runs (paused: disabled). */
export function RecaptureButton({ mode, collapse = true }: { mode: MonitoringMode; collapse?: boolean }) {
  const all = useMonitoring();
  const upper = mode === 'upper_body';
  const session = upper ? all.upper : all.keyboard;
  const label = upper ? '기준 다시 잡기' : '위치 다시 잡기';
  if (!session.controls.isRunning) return null;
  return <button type="button" disabled={session.controls.isPaused} onClick={upper ? all.upper.recalibrate : all.keyboard.remap}
    aria-label={`${modeName(mode)} ${label}`} title={label}
    className={`ui-btn ${collapse ? 'w-8 px-0 @min-[32rem]/monitor:w-auto @min-[32rem]/monitor:px-3' : ''}`}>
    <RotateCcw size={14} /><span className={collapse ? 'hidden @min-[32rem]/monitor:inline' : ''}>{label}</span>
  </button>;
}

/** Opens the camera settings window for this mode. */
export function CameraButton({ mode, collapse = true }: { mode: MonitoringMode; collapse?: boolean }) {
  const all = useMonitoring();
  const session = mode === 'upper_body' ? all.upper : all.keyboard;
  return <button type="button" onClick={session.camera.open} aria-label={`${modeName(mode)} 카메라 설정`} title="카메라 설정"
    className={`ui-btn ${collapse ? 'w-8 px-0 @min-[34rem]/monitor:w-auto @min-[34rem]/monitor:px-3' : ''}`}>
    <Settings2 size={16} /><span className={collapse ? 'hidden @min-[34rem]/monitor:inline' : ''}>카메라 설정</span>
  </button>;
}

/**
 * 나란히 보기의 모드 한 열(시안 27): 머리(이름·상태·측정 제어·카메라 설정) → 지금 점수 → 카메라 화면 → 최근 5분 그래프.
 * 그래프는 Dashboard가 넘겨 줍니다. 안내는 따로 칸을 두지 않고 카메라 화면 안 아래쪽 띠에 그립니다.
 */
function LiveCard({ modeId, chart, className, onStop }: CardProps & { modeId: MonitoringMode }) {
  const upper = modeId === 'upper_body';
  const name = modeName(modeId);
  return <section id={`dashboard-${modeId}`} aria-label={`${name} 모니터링`}
    className={`flex min-w-0 flex-col overflow-hidden rounded-[10px] border border-border bg-surface ${className ?? ''}`}>
    <header className="@container/monitor grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-border px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className={`hidden size-8 shrink-0 items-center justify-center rounded-lg @min-[24rem]/monitor:flex ${upper ? 'bg-mode-upper-soft text-mode-upper' : 'bg-mode-keyboard-soft text-mode-keyboard'}`}><ModeIcon mode={modeId} size={17} /></span>
        <div className="min-w-0"><h2 className="font-extrabold leading-5 text-heading">{name}</h2><SessionStatus modeId={modeId} /></div>
      </div>
      <div className="flex items-center gap-1.5">
        <SessionActions modeId={modeId} onStop={onStop} />
        <RecaptureButton mode={modeId} />
        <CameraButton mode={modeId} />
      </div>
    </header>
    <div className="dashboard-metrics @container px-3.5 py-2.5 [--monitor-meter-size:clamp(3.25rem,min(20cqw,12dvh),6rem)]"><ModeMetrics mode={modeId} /></div>
    <MonitoringPreview modeId={modeId} fitHeight={!!chart}>{upper ? <CameraGuidance /> : <KeyboardGuidance />}</MonitoringPreview>
    {chart && <div className="dashboard-trend flex min-h-0 min-w-0 flex-1 flex-col px-3.5 pb-2.5 pt-2">{chart}</div>}
  </section>;
}
export const UpperCard = (props: CardProps) => <LiveCard {...props} modeId="upper_body" />;
export const KeyboardCard = (props: CardProps) => <LiveCard {...props} modeId="keyboard" />;
