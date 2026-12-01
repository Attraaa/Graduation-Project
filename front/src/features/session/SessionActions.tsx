import { Pause, Play, Square } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { recordingDeletionPending, subscribeRecordingDeletion } from '../records/deletion';
import { useMonitoring } from './monitoringContext';
import { modeName, type MonitoringMode } from './modes';

// Below 25rem of the surrounding @container/monitor only the icons show.
const ICON_FIRST = 'w-8 px-0 @min-[25rem]/monitor:w-auto @min-[25rem]/monitor:px-3';
const LABEL = 'hidden @min-[25rem]/monitor:inline';

/**
 * 측정 제어(시안 27의 차분한 버튼, Slack 모양). 실행 중이면 일시정지(일시정지 중이면 재개)와 중지만, 멈춰 있으면 시작만
 * 보여 줍니다. 시작·재개는 옅은 초록, 중지는 빨간 글자로만 구분합니다.
 */
export default function SessionActions({ modeId, onStop }: { modeId: MonitoringMode; onStop?: (mode: MonitoringMode) => void }) {
  const all = useMonitoring();
  const session = modeId === 'upper_body' ? all.upper : all.keyboard;
  const name = modeName(modeId);
  const { controls } = session;
  const deleting = useSyncExternalStore(subscribeRecordingDeletion, recordingDeletionPending, recordingDeletionPending);
  const pauseLabel = controls.isPaused ? '재개' : '일시정지';
  return <div role="group" aria-label={`${name} 측정 제어`} className="flex items-center gap-1.5">
    {controls.isRunning ? <>
      <button type="button" aria-label={`${name} ${pauseLabel}`} title={pauseLabel} onClick={controls.isPaused ? controls.resume : controls.pause}
        className={`ui-btn ${controls.isPaused ? 'is-go' : ''} ${ICON_FIRST}`}>
        {controls.isPaused ? <Play size={13} fill="currentColor" /> : <Pause size={13} fill="currentColor" />}
        <span className={LABEL}>{pauseLabel}</span>
      </button>
      <button type="button" aria-label={`${name} 중지`} title="중지" onClick={onStop ? () => onStop(modeId) : controls.stop} className={`ui-btn is-stop ${ICON_FIRST}`}>
        <Square size={12} fill="currentColor" /><span className={LABEL}>중지</span>
      </button>
    </> : <button type="button" data-session-start={modeId} disabled={deleting} title={deleting ? '기록을 삭제한 뒤 측정을 시작할 수 있어요' : undefined}
      aria-label={`${name} 시작`} onClick={session.start} className="ui-btn is-go"><Play size={13} fill="currentColor" />시작</button>}
  </div>;
}
