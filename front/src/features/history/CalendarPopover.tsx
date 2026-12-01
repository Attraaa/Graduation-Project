import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { calendarDays, canMoveForward, leadingBlanks, movePeriod, periodTitle, spokenDay, visibleDates } from './calendar';
import { MODE_DOT } from './labels';
import { useHistoryData } from './useHistoryData';
import './datePopover.css';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/**
 * The small month calendar shared by 통계 (one day) and AI 총평 (a range of up to 7 days), 2026-12-01. It opens from a
 * date button, shows which days have records, and closes on Escape or a press outside it; the page decides what a
 * pressed day does. Future days cannot be chosen.
 */
export default function CalendarPopover({ label, from, to = from, today, trigger, onSelect, onClose, footer, className = '' }: {
  label: string; from: string; to?: string; today: string; trigger: RefObject<HTMLElement | null>;
  onSelect: (date: string) => void; onClose: () => void; footer?: ReactNode; className?: string;
}) {
  const [month, setMonth] = useState(to);
  const dates = visibleDates('month', month);
  const { byDate, status } = useHistoryData('month', month, today);
  const recordsStatus = status.history === 'loading' || status.keyboard === 'loading' ? 'loading'
    : status.history === 'ready' && status.keyboard === 'ready' ? 'ready' : 'error';
  const days = calendarDays(dates, byDate, today);
  const box = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useLayoutEffect(() => { close.current = onClose; });
  useLayoutEffect(() => {
    grid.current?.querySelector<HTMLButtonElement>('button[data-edge="true"]:not(:disabled), button[data-today="true"]')?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close.current();
      trigger.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!box.current?.contains(target) && !trigger.current?.contains(target)) close.current();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onPointer); };
  }, [trigger]);
  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = STEP[event.key];
    if (!step) return;
    const buttons = [...(grid.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    const next = buttons[buttons.indexOf(document.activeElement as HTMLButtonElement) + step];
    if (next && !next.disabled) { event.preventDefault(); next.focus(); }
  };
  return (
    <div ref={box} role="dialog" aria-label={label} className={`date-popover ${className}`}>
      <header>
        <button type="button" aria-label="이전 기간" className="ui-btn is-ghost is-icon is-sm" onClick={() => setMonth(movePeriod('month', month, -1, today))}><ChevronLeft size={16} /></button>
        <h2>{periodTitle('month', dates)}</h2>
        <button type="button" aria-label="다음 기간" className="ui-btn is-ghost is-icon is-sm" disabled={!canMoveForward('month', month, today)}
          onClick={() => setMonth(movePeriod('month', month, 1, today))}><ChevronRight size={16} /></button>
      </header>
      <section aria-label="달력">
        <div ref={grid} className="date-grid" onKeyDown={moveFocus}>
          {WEEKDAYS.map(day => <span key={day} aria-hidden="true" className="weekday">{day}</span>)}
          {Array.from({ length: leadingBlanks('month', dates) }, (_, index) => <span key={`blank-${index}`} aria-hidden="true" />)}
          {days.map(day => {
            const edge = day.date === from || day.date === to, between = day.date > from && day.date < to;
            return <button key={day.date} type="button" disabled={day.isFuture} aria-pressed={edge || between} aria-label={spokenDay(day, recordsStatus)}
              aria-current={day.isToday ? 'date' : undefined} data-edge={edge} data-between={between} data-today={day.isToday}
              onClick={() => onSelect(day.date)}>
              {Number(day.date.slice(8))}
              <span className="dots">{day.modes.map(mode => <i key={mode} className={MODE_DOT[mode]} />)}</span>
            </button>;
          })}
        </div>
      </section>
      {footer && <div className="date-popover-foot">{footer}</div>}
    </div>
  );
}
