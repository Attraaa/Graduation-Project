import { useLayoutEffect, useRef, type Ref } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { longDate, minutesText } from '../dashboard/format';
import type { SourceStatus } from '../dashboard/SourceState';
import type { CalendarDay } from './calendar';
import { MODE_DOT, MODE_NAME } from './labels';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
/** 상체 includes the eye since 2026-11-28 (one camera run is one row), so the legend names both parts. */
const LEGEND = [{ mode: 'upper', name: '상체 (자세·눈)' }, { mode: 'keyboard', name: MODE_NAME.keyboard }] as const;
const EMPTY_LABEL = { loading: '기록 불러오는 중', error: '기록을 불러오지 못함', ready: '기록 없음' };

const spokenDay = (day: CalendarDay, recordsStatus: SourceStatus) => day.modes.length > 0
  ? `${longDate(day.date)}, ${day.modes.map(mode => MODE_NAME[mode]).join(', ')} ${minutesText(day.totalMs)}`
  : `${longDate(day.date)}, ${EMPTY_LABEL[day.isFuture ? 'ready' : recordsStatus]}`;

const Dots = ({ day }: { day: CalendarDay }) => <span className="flex h-2 gap-0.5">
  {day.modes.map(mode => <span key={mode} aria-hidden="true" className={`h-2 w-2 rounded-full ${MODE_DOT[mode]}`} />)}
</span>;

function DayCell({ day, selected, between, recordsStatus, buttonRef, onSelect }: {
  day: CalendarDay; selected: boolean; between: boolean; recordsStatus: SourceStatus; buttonRef?: Ref<HTMLButtonElement>;
  onSelect: (date: string) => void;
}) {
  const recorded = day.modes.length > 0;
  return (
    <button ref={buttonRef} type="button" disabled={day.isFuture} aria-pressed={selected || between} aria-label={spokenDay(day, recordsStatus)}
      aria-current={day.isToday ? 'date' : undefined} onClick={() => onSelect(day.date)}
      className={`flex min-h-13 min-w-0 cursor-pointer flex-col items-center gap-1 rounded-lg border px-0.5 py-1.5 text-center @lg:min-h-15 @lg:items-start @lg:p-2 @lg:text-left ${
        selected ? 'border-primary bg-primary-soft' : between ? 'border-primary-soft-border bg-primary-soft'
          : day.isFuture ? 'border-dashed border-border bg-surface-muted' : 'border-border bg-surface hover:bg-nav-active'
      } ${day.isFuture ? 'cursor-default opacity-40' : ''}`}>
      <span className="flex max-w-full flex-wrap items-center gap-1">
        <span className={`text-sm font-bold ${day.isToday ? 'text-primary' : recorded ? 'text-heading' : 'text-muted'}`}>{Number(day.date.slice(8))}</span>
        {day.isToday && <span className="hidden rounded bg-primary px-1 text-[10px] font-bold text-on-primary @2xl:inline">오늘</span>}
      </span>
      {recorded && <Dots day={day} />}
      {recorded && <span className="hidden max-w-full text-xs text-muted @lg:inline">{minutesText(day.totalMs)}</span>}
    </button>
  );
}

/**
 * Month (or week) calendar: mode dots and measured time per day, faded empty days, disabled future days. With
 * `header`, it shows its own title, arrows and legend (AI 총평's date picker); 학습이력 keeps those in its page header.
 */
export default function HistoryCalendar({ title, days, blanks, selected, rangeEnd = selected, recordsStatus, focusSelected, canForward, onSelect, onMove, header = true }: {
  title: string; days: CalendarDay[]; blanks: number; selected: string; rangeEnd?: string;
  recordsStatus: SourceStatus; focusSelected?: boolean; canForward: boolean;
  onSelect: (date: string) => void; onMove: (direction: -1 | 1) => void; header?: boolean;
}) {
  const selectedDay = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (focusSelected) selectedDay.current?.focus({ preventScroll: true });
  }, [focusSelected, selected]);
  return (
    <section aria-label="달력" className="@container rounded-[10px] border border-border bg-surface p-3">
      {header && <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button type="button" aria-label="이전 기간" onClick={() => onMove(-1)} className="ui-btn is-ghost is-icon is-sm"><ChevronLeft size={16} /></button>
          <h2 className="text-sm font-extrabold text-heading">{title}</h2>
          <button type="button" aria-label="다음 기간" disabled={!canForward} onClick={() => onMove(1)} className="ui-btn is-ghost is-icon is-sm"><ChevronRight size={16} /></button>
        </div>
      </div>}
      <div className="mb-1 grid grid-cols-7 gap-1 text-center text-xs text-muted @lg:gap-1.5">{WEEKDAYS.map(day => <span key={day}>{day}</span>)}</div>
      <div className="grid grid-cols-7 gap-1 @lg:gap-1.5">
        {Array.from({ length: blanks }, (_, index) => <span key={`blank-${index}`} aria-hidden="true" />)}
        {days.map(day => <DayCell key={day.date} day={day} selected={day.date === selected || day.date === rangeEnd}
          between={day.date > selected && day.date < rangeEnd} recordsStatus={recordsStatus}
          buttonRef={day.date === selected ? selectedDay : undefined} onSelect={onSelect} />)}
      </div>
      <ul className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
        {LEGEND.map(item => (
          <li key={item.mode} className="flex items-center gap-1">
            <span aria-hidden="true" className={`h-2 w-2 rounded-full ${MODE_DOT[item.mode]}`} />{item.name}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 학습이력's week: seven day buttons with the modes measured that day (Slack layout, 2026-12-01). */
export function WeekStrip({ days, selected, recordsStatus, focusSelected, onSelect }: {
  days: CalendarDay[]; selected: string; recordsStatus: SourceStatus; focusSelected?: boolean; onSelect: (date: string) => void;
}) {
  const selectedDay = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (focusSelected) selectedDay.current?.focus({ preventScroll: true });
  }, [focusSelected, selected]);
  return (
    <div role="group" aria-label="주간 날짜" className="grid grid-cols-7 gap-1.5">
      {days.map(day => (
        <button key={day.date} ref={day.date === selected ? selectedDay : undefined} type="button" disabled={day.isFuture}
          aria-pressed={day.date === selected} aria-label={spokenDay(day, recordsStatus)} aria-current={day.isToday ? 'date' : undefined}
          onClick={() => onSelect(day.date)}
          className={`flex min-w-0 cursor-pointer flex-col items-center gap-0.5 rounded-[10px] border px-1 py-1.5 text-xs ${
            day.date === selected ? 'border-primary bg-primary-soft text-heading' : 'border-border text-muted hover:bg-nav-active'
          } disabled:cursor-default disabled:border-dashed disabled:opacity-40`}>
          <span>{WEEKDAYS[new Date(`${day.date}T00:00:00Z`).getUTCDay()]}</span>
          <b className={`text-base leading-5 ${day.isToday ? 'text-primary' : 'text-heading'}`}>{Number(day.date.slice(8))}</b>
          <Dots day={day} />
        </button>
      ))}
    </div>
  );
}
