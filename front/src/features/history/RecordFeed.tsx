import { Activity, Keyboard } from 'lucide-react';
import { clockText, dayHeading, minutesText } from '../dashboard/format';
import { isRecordingHere } from '../records/recording';
import { entryKey, entryMs } from './calendar';
import type { HistoryEntry } from './calendar';
import { entrySummary } from './detail';
import { MODE_NAME } from './labels';

/** A row still being saved by this app run (other runs that never ended show 중단됨 in the detail instead). */
function liveHere(entry: HistoryEntry) {
  if (!entry.running) return false;
  const records = entry.source.mode === 'upper' ? [...entry.source.records, ...(entry.source.eye ? [entry.source.eye] : [])] : [entry.source.stored.record];
  return records.some(record => record.status === 'running' && isRecordingHere(record.owner, record.id));
}

/**
 * One record as a Slack message (2026-12-01): the mode as the sender, its start–end time, then the row's main numbers
 * and length (시안 H01). One 상체 row holds the neck, balance and eye of one camera run. Pressing it opens the detail
 * in the right pane; record states other than 기록 중 stay in the detail.
 */
export function RecordMessage({ entry, selected, onSelect }: { entry: HistoryEntry; selected: boolean; onSelect: () => void }) {
  const upper = entry.mode === 'upper';
  const summary = entrySummary(entry);
  const live = liveHere(entry);
  return (
    <button type="button" aria-pressed={selected} onClick={onSelect}
      className="ui-row grid grid-cols-[36px_minmax(0,1fr)] gap-x-2.5 px-2.5 py-2">
      <span aria-hidden="true" className={`grid h-9 w-9 place-items-center rounded-lg ${upper ? 'bg-mode-upper-soft text-mode-upper' : 'bg-mode-keyboard-soft text-mode-keyboard'}`}>
        {upper ? <Activity size={18} /> : <Keyboard size={18} />}
      </span>
      <span className="min-w-0">
        <span className="flex flex-wrap items-baseline gap-x-1.5">
          <b className="text-sm font-extrabold text-heading">{MODE_NAME[entry.mode]}</b>
          <span className="text-xs tabular-nums text-muted">{`${clockText(entry.startedAt, entry.offsetMinutes)} – ${live ? '' : clockText(entry.endedAt, entry.offsetMinutes)}`}</span>
          {live && <span className="ui-badge is-live">기록 중</span>}
        </span>
        <span className="mt-0.5 block text-[13px] tabular-nums text-heading">{[summary, minutesText(entryMs(entry))].filter(Boolean).join(' · ')}</span>
      </span>
    </button>
  );
}

/** One day of the list: the line with its date, then its rows (newest first, the order calendar.ts gives). */
export function RecordDay({ date, today, entries, selectedKey, onSelect }: {
  date: string; today: string; entries: HistoryEntry[]; selectedKey: string | null; onSelect: (date: string, key: string) => void;
}) {
  return (
    <section id={`history-day-${date}`} aria-label={`${dayHeading(date, today)} 기록 ${entries.length}회`} className="scroll-mt-2">
      <div className="ui-divider"><span>{dayHeading(date, today)}</span></div>
      <ol className="space-y-0.5">
        {entries.map(entry => <li key={entryKey(entry)}>
          <RecordMessage entry={entry} selected={entryKey(entry) === selectedKey} onSelect={() => onSelect(date, entryKey(entry))} />
        </li>)}
      </ol>
    </section>
  );
}
