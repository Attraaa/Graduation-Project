import { useId } from 'react';
import { Check, X } from 'lucide-react';
import ModalFrame from '../../components/dialog/ModalFrame';
import { modeName, type MonitoringMode } from './modes';
import { measurementDuration, type MeasurementSummary } from './measurementSummary';

/** The completion popup (Slack window): the run's time and numbers as name | value pairs, then 닫기 and 통계로 이동하기. */
export default function MeasurementEndedDialog({ mode, remaining, summary, onClose, returnFocus, onStatistics }: {
  mode: MonitoringMode;
  remaining: { mode: MonitoringMode; paused: boolean } | null;
  summary?: MeasurementSummary;
  onClose: () => void;
  returnFocus?: () => HTMLElement | null;
  onStatistics: () => void;
}) {
  const title = useId(), description = useId();
  const other = remaining && modeName(remaining.mode);
  const accent = mode === 'upper_body' ? 'bg-mode-upper-soft text-mode-upper' : 'bg-mode-keyboard-soft text-mode-keyboard';
  return <ModalFrame aria-labelledby={title} aria-describedby={remaining ? description : undefined} onDismiss={onClose} returnFocus={returnFocus}>
    <header className="modal-head">
      <span aria-hidden="true" className={`modal-icon ${accent}`}><Check size={18} strokeWidth={3} /></span>
      <h2 id={title}>{modeName(mode)} 측정이 종료되었습니다</h2>
      <button type="button" onClick={onClose} className="ui-btn is-ghost is-icon" aria-label="창 닫기" title="닫기"><X size={18} /></button>
    </header>
    <div className="modal-body">
      {summary && <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <div className="min-w-0">
          <dt className="text-[12.5px] font-extrabold text-heading">측정 시간</dt>
          <dd className="text-[15px] tabular-nums text-heading">{measurementDuration(summary.seconds)}</dd>
        </div>
        {summary.metrics.map(metric => <div key={metric.label} className="min-w-0">
          <dt className="break-keep text-[12.5px] font-extrabold text-heading">{metric.label}</dt>
          <dd className="text-[15px] tabular-nums text-heading">
            {metric.value === null ? '—' : <>{metric.value.toFixed(metric.digits ?? 0)} <small className="text-xs text-muted">{metric.unit}</small></>}
          </dd>
        </div>)}
      </dl>}
      {remaining && <p id={description} className="mt-3 text-[13px] text-muted">
        {remaining.paused ? `${other} 측정은 일시정지 상태입니다.` : `${other} 측정은 계속 진행 중입니다.`}
      </p>}
    </div>
    <footer className="modal-foot">
      <button data-modal-autofocus type="button" className="ui-btn is-lg" onClick={onClose}>닫기</button>
      <button type="button" className="ui-btn is-lg is-primary" onClick={onStatistics}>통계로 이동하기</button>
    </footer>
  </ModalFrame>;
}
