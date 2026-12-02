import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { BarChart2, CalendarDays, ChevronDown } from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Page from '../components/layout/Page';
import { usePane, usePaneResize } from '../components/layout/pane';
import DayDetail from '../features/dashboard/DayDetail';
import { SourceError, SourceLoading } from '../features/dashboard/SourceState';
import { longDate } from '../features/dashboard/format';
import { pastDateOrNull } from '../features/dashboard/summary';
import KeyboardStatistics from '../features/keyboard/KeyboardStatistics';
import CalendarPopover from '../features/history/CalendarPopover';
import { todayDateKey } from '../features/records/views';
import UpperBodyPanel from '../features/statistics/UpperBodyPanel';
import type { PeriodDays } from '../features/statistics/period';
import { rangeText } from '../features/statistics/text';
import { useStatisticsData } from '../features/statistics/useStatisticsData';

/** Two tabs since 2026-11-28 (시안 S02): 상체 carries the eye, measured by the same camera, as its 눈 section. */
type StatMode = 'upper' | 'keyboard';
const MODES: { id: StatMode; name: string; dot: string }[] = [
  { id: 'upper', name: '상체', dot: 'bg-mode-upper' },
  { id: 'keyboard', name: '키보드', dot: 'bg-mode-keyboard' },
];
const PERIODS: PeriodDays[] = [1, 7, 30];

/**
 * 통계 (Slack layout, 2026-12-01): header, the 상체·키보드 tabs with the period on the same line, the tab's sections,
 * and the right pane with one day's summary. A day chosen in a date chart goes to the pane (2026-12-01 decision);
 * the pane links to that day's history.
 */
export default function Statistics() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const today = todayDateKey();
  const end = pastDateOrNull(params.get('end'), today) ?? today;
  const requestedDays = Number(params.get('days'));
  const days = requestedDays === 7 || requestedDays === 30 ? requestedDays : 1;
  const requestedMode = params.get('mode');
  const mode: StatMode = requestedMode === 'keyboard' ? 'keyboard' : 'upper';
  // The former 안구 tab: an old `mode=eye` address opens 상체 at its 눈 section.
  const focusEye = requestedMode === 'eye';
  const update = (key: 'end' | 'days' | 'mode', next: string) => setParams(current => {
    const updated = new URLSearchParams(current);
    updated.set(key, next);
    return updated;
  }, { replace: true });
  const { summary, keyboard, status, retrySource } = useStatisticsData(end, days);
  const pane = usePane('statistics');
  const paneDrag = usePaneResize(pane, 'normal');
  // A picked day belongs to the period it was picked in.
  const period = `${end}:${days}`;
  const [picked, setPicked] = useState<{ period: string; date: string } | null>(null);
  const pickedDate = picked?.period === period ? picked.date : undefined;
  const shownDate = pickedDate ?? (days === 1 ? end : summary.days.findLast(day => day.hasRecords)?.date ?? end);
  const shownDay = summary.days.find(day => day.date === shownDate);
  const tabs = useRef<Partial<Record<StatMode, HTMLButtonElement | null>>>({});
  // The day of the 1-day view is chosen in the small calendar shared with AI 총평 (2026-12-01), not the system date box.
  const dateButton = useRef<HTMLButtonElement>(null);
  const [choosingDate, setChoosingDate] = useState(false);
  useLayoutEffect(() => {
    if (state?.focusStatisticsTab) tabs.current[mode]?.focus({ preventScroll: true });
  }, [mode, state]);
  const switchTab = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = MODES.findIndex(item => item.id === mode);
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = (index + MODES.length - 1) % MODES.length; break;
      case 'ArrowRight': next = (index + 1) % MODES.length; break;
      case 'Home': next = 0; break;
      case 'End': next = MODES.length - 1; break;
      default: return;
    }
    event.preventDefault();
    update('mode', MODES[next].id);
    tabs.current[MODES[next].id]?.focus();
  };
  const openHistory = (date: string) => navigate(`/history?date=${date}`, { state: { focusHistoryDate: true } });
  // A day pressed in a chart opens the pane; one chosen in the list under it only changes the pane's day.
  const selectDate = (date: string, open = true) => { setPicked({ period, date }); if (open) pane.show(); };
  const detail = (date: string) => {
    const day = summary.days.find(item => item.date === date);
    return day?.hasRecords ? <DayDetail day={day} hint="눌러서 그날 요약 보기" /> : null;
  };
  const shared = { today, detail, onSelectDate: selectDate, selectedDate: pickedDate, onOpenHistory: () => openHistory(end) };
  const panel = (id: StatMode) => {
    if (id === 'keyboard') {
      return status.keyboard === 'loading' ? <SourceLoading className="h-96" />
        : status.keyboard === 'error' ? <SourceError onRetry={retrySource.keyboard} />
        : <KeyboardStatistics data={keyboard} date={end} days={days} {...shared} />;
    }
    return status.posture === 'loading' && status.eye === 'loading' ? <SourceLoading className="h-96" />
      : <UpperBodyPanel summary={summary} periodDays={days} focusEye={focusEye}
        status={{ posture: status.posture, eye: status.eye }} retry={{ posture: retrySource.posture, eye: retrySource.eye }} {...shared} />;
  };
  const loadingDay = status.posture === 'loading' || status.eye === 'loading' || status.keyboard === 'loading';
  const periodText = days === 1 ? longDate(end) : rangeText(summary.range.dates[0], end);

  return (
    <Page title="통계" icon={<BarChart2 size={17} />} sub={periodText}
      tabs={<>
        <div role="tablist" aria-label="모드" className="ui-tabs">
          {MODES.map(item => (
            <button key={item.id} ref={element => { tabs.current[item.id] = element; }} type="button" role="tab" aria-selected={mode === item.id}
              id={`stats-tab-${item.id}`} aria-controls={`stats-panel-${item.id}`} tabIndex={mode === item.id ? 0 : -1}
              onKeyDown={switchTab} onClick={() => update('mode', item.id)}>
              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${item.dot}`} />{item.name}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 py-1.5">
          {days === 1 && <div className="relative">
            <button ref={dateButton} type="button" className="ui-btn" aria-haspopup="dialog" aria-expanded={choosingDate}
              aria-label={`조회 날짜 ${longDate(end)}`} onClick={() => setChoosingDate(open => !open)}>
              <CalendarDays size={15} />{longDate(end)}<ChevronDown size={14} className="text-muted" />
            </button>
            {choosingDate && <CalendarPopover label="조회 날짜 고르기" from={end} today={today} trigger={dateButton} className="right-0 top-full mt-1.5"
              onClose={() => setChoosingDate(false)}
              onSelect={date => { if (pastDateOrNull(date, today)) update('end', date); setChoosingDate(false); dateButton.current?.focus(); }} />}
          </div>}
          {end !== today && (
            <button type="button" onClick={() => update('end', today)} className="ui-link text-[13px]">{days === 1 ? '오늘 보기' : '오늘까지 보기'}</button>
          )}
          <div role="group" aria-label="기간" className="ui-seg">
            {PERIODS.map(value => (
              <button key={value} type="button" aria-pressed={days === value} onClick={() => update('days', String(value))}>{`${value}일`}</button>
            ))}
          </div>
        </div>
      </>}
      pane={{ state: pane, resize: paneDrag, label: '그날 요약 패널', title: longDate(shownDate), sub: pickedDate ? '그래프에서 고른 날' : days === 1 ? '조회한 날' : '기간의 마지막 기록',
        children: <>
          {loadingDay && !shownDay?.hasRecords ? <SourceLoading className="h-28" />
            : shownDay?.hasRecords ? <DayDetail plain day={shownDay} />
            : <p className="text-sm text-muted">이 날은 측정 기록이 없어요.</p>}
          <button type="button" className="ui-link self-start text-sm" onClick={() => openHistory(shownDate)}>학습이력에서 보기 →</button>
        </> }}>
      {MODES.map(item => <section key={item.id} role="tabpanel" id={`stats-panel-${item.id}`}
        aria-labelledby={`stats-tab-${item.id}`} hidden={mode !== item.id}>
        {mode === item.id && panel(item.id)}
      </section>)}
    </Page>
  );
}
