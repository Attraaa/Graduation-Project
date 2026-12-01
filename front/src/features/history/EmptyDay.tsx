import { Play } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { recordingDeletionPending, subscribeRecordingDeletion } from '../records/deletion';
import { longDate } from '../dashboard/format';

export type StartMode = 'upper_body' | 'keyboard';
const STARTS: { id: StartMode; name: string; color: string }[] = [
  { id: 'upper_body', name: '상체', color: 'bg-mode-upper' },
  { id: 'keyboard', name: '키보드', color: 'bg-mode-keyboard' },
];

/** A chosen day without records. Today offers the two monitoring starts; a past day offers its closest recorded days. */
export default function EmptyDay({ date, isToday, previous, next, onSelect, onStart }: {
  date: string; isToday: boolean; previous: string | null; next: string | null;
  onSelect: (date: string) => void; onStart: (mode: StartMode) => void;
}) {
  const deleting = useSyncExternalStore(subscribeRecordingDeletion, recordingDeletionPending, recordingDeletionPending);
  return (
    <section aria-label={`${longDate(date)} 기록`} className="flex flex-col items-center gap-3 rounded-[10px] border border-dashed border-border-strong px-4 py-8 text-center">
      {isToday ? <>
        <p className="font-bold text-heading">오늘은 아직 측정하지 않았어요</p>
        <p className="text-sm text-muted">측정을 시작하면 여기에 오늘 기록이 쌓여요.</p>
        <div className="flex flex-wrap justify-center gap-2">
          {STARTS.map(mode => (
            <button key={mode.id} type="button" disabled={deleting} onClick={() => onStart(mode.id)} className="ui-btn is-lg">
              <span aria-hidden="true" className={`flex h-5 w-5 items-center justify-center rounded-full text-white ${mode.color}`}>
                <Play size={10} fill="currentColor" className="ml-px" />
              </span>
              {mode.name}
            </button>
          ))}
        </div>
        {previous && <button type="button" onClick={() => onSelect(previous)} className="ui-link text-sm">{`← 가장 최근 기록: ${longDate(previous)} 보기`}</button>}
      </> : <>
        <p className="font-bold text-heading">{`${longDate(date)} · 이 날은 측정 기록이 없어요`}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {previous && <button type="button" onClick={() => onSelect(previous)} className="ui-btn">{`← ${longDate(previous)} 기록 보기`}</button>}
          {next && <button type="button" onClick={() => onSelect(next)} className="ui-btn">{`${longDate(next)} 기록 보기 →`}</button>}
        </div>
      </>}
    </section>
  );
}
