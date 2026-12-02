import { useLayoutEffect, useRef, type Ref } from 'react';
import { minutesText } from '../dashboard/format';
import type { SourceStatus } from '../dashboard/SourceState';
import { spokenDay, type CalendarDay } from './calendar';
import { MODE_DOT, MODE_NAME } from './labels';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
/** 상체 includes the eye since 2026-11-28 (one camera run is one row), so the legend names both parts. */
const LEGEND = [{ mode: 'upper', name: '상체 (자세·눈)' }, { mode: 'keyboard', name: MODE_NAME.keyboard }] as const;

const Dots = ({ day }: { day: CalendarDay }) => <span className="flex h-2 gap-0.5">
  {day.modes.map(mode => <span key={mode} aria-hidden="true" className={`h-2 w-2 rounded-full ${MODE_DOT[mode]}`} />)}
</span>;

function DayCell({ day, selected, recordsStatus, buttonRef, onSelect }: {
  day: CalendarDay; selected: boolean; recordsStatus: SourceStatus; buttonRef?: Ref<HTMLButtonElement>;
  onSelect: (date: string) => void;
}) {
  const recorded = day.modes.length > 0;
  return (
    <button ref={buttonRef} type="button" disabled={day.isFuture} aria-pressed={selected} aria-label={spokenDay(day, recordsStatus)}
      aria-current={day.isToday ? 'date' : undefined} onClick={() => onSelect(day.date)}
      className={`flex min-h-13 min-w-0 cursor-pointer flex-col items-center gap-1 rounded-lg border px-0.5 py-1.5 text-center @lg:min-h-15 @lg:items-start @lg:p-2 @lg:text-left ${
        selected ? 'border-primary bg-primary-soft'
          : day.isFuture ? 'border-dashed border-border bg-surface-muted' : 'border-border bg-surface hover:bg-nav-active'
      } ${day.isFuture ? 'cursor-default opacity-40' : ''}`}>
      <span className="flex max-w-full flex-wrap items-center gap-1">
        <span className={`text-sm font-bold ${day.isToday ? 'text-primary' : recorded ? 'text-heading' : 'text-muted'}`}>{Number(day.date.slice(8))}</span>
        {day.isToday && <span className="hidden rounded bg-primary-soft px-1 text-[10px] font-bold text-primary-soft-text @2xl:inline">오늘</span>}
      </span>
      {recorded && <Dots day={day} />}
      {recorded && <span className="hidden max-w-full text-xs text-muted @lg:inline">{minutesText(day.totalMs)}</span>}
    </button>
  );
}

/**
 * 학습이력's month: mode dots and measured time per day, faded empty days, disabled future days. The month and its
 * arrows are in the page header; picking a date elsewhere uses the small `CalendarPopover`.
 */
export default function HistoryCalendar({ days, blanks, selected, recordsStatus, focusSelected, onSelect }: {
  days: CalendarDay[]; blanks: number; selected: string; recordsStatus: SourceStatus; focusSelected?: boolean;
  onSelect: (date: string) => void;
}) {
  const selectedDay = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (focusSelected) selectedDay.current?.focus({ preventScroll: true });
  }, [focusSelected, selected]);
  return (
    <section aria-label="달력" className="@container rounded-[10px] border border-border bg-surface p-3">
      <div className="mb-1 grid grid-cols-7 gap-1 text-center text-xs text-muted @lg:gap-1.5">{WEEKDAYS.map(day => <span key={day}>{day}</span>)}</div>
      <div className="grid grid-cols-7 gap-1 @lg:gap-1.5">
        {Array.from({ length: blanks }, (_, index) => <span key={`blank-${index}`} aria-hidden="true" />)}
        {days.map(day => <DayCell key={day.date} day={day} selected={day.date === selected} recordsStatus={recordsStatus}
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
