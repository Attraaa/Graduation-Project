import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Page from '../components/layout/Page';
import { usePane } from '../components/layout/pane';
import { SourceError } from '../features/dashboard/SourceState';
import { clockText, dayHeading, longDate } from '../features/dashboard/format';
import { pastDateOrNull } from '../features/dashboard/summary';
import { calendarDays, canMoveForward, entryKey, leadingBlanks, movePeriod, neighborDates, periodTitle, visibleDates } from '../features/history/calendar';
import type { CalendarView, HistoryEntry } from '../features/history/calendar';
import EmptyDay from '../features/history/EmptyDay';
import { useMonitoring } from '../features/session/monitoringContext';
import HistoryCalendar, { WeekStrip } from '../features/history/HistoryCalendar';
import { MODE_NAME } from '../features/history/labels';
import RecordDetail from '../features/history/RecordDetail';
import { RecordDay } from '../features/history/RecordFeed';
import { useHistoryData } from '../features/history/useHistoryData';
import { useRecordDetail } from '../features/history/useRecordDetail';
import { todayDateKey } from '../features/records/views';
import { setHomeLayout, homePath } from '../features/dashboard/homeView';

const VIEWS: { id: CalendarView; name: string }[] = [{ id: 'week', name: '주간' }, { id: 'month', name: '월간' }];
const recordTitle = (entry: HistoryEntry) =>
  `${MODE_NAME[entry.mode]} · ${clockText(entry.startedAt, entry.offsetMinutes)} – ${clockText(entry.endedAt, entry.offsetMinutes)}`;
const scrollToDay = (date: string, smooth = true) =>
  document.getElementById(`history-day-${date}`)?.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });

/**
 * 학습이력 (Slack layout, 2026-12-01). 주간: a strip of the week's days, then every record of that week under a line
 * per day, newest first (2026-12-01 decision); a day in the strip scrolls to its records. 월간: the month calendar and
 * the chosen day's records. Pressing a record opens it in the right pane.
 */
const LearningHistory = () => {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const monitoring = useMonitoring();
  const today = todayDateKey();
  const date = pastDateOrNull(params.get('date'), today) ?? today;
  const [view, setView] = useState<CalendarView>('week');
  const [picked, setPicked] = useState<string | null>(null);
  const pane = usePane('history');
  const { byDate, hasLoadedCameraRecords, status, retryHistory, retryKeyboard } = useHistoryData(view, date, today);
  const loading = status.history === 'loading' || status.keyboard === 'loading';
  const calendarStatus = loading ? 'loading' : status.history === 'ready' && status.keyboard === 'ready' ? 'ready' : 'error';
  const dates = visibleDates(view, date);
  const days = calendarDays(dates, byDate, today);
  const dayEntries = byDate.get(date) ?? [];
  const feedDates = view === 'week' ? dates.toReversed().filter(day => (byDate.get(day)?.length ?? 0) > 0) : dayEntries.length ? [date] : [];
  const feed = feedDates.flatMap(day => byDate.get(day) ?? []);
  const selected = feed.find(entry => entryKey(entry) === picked) ?? dayEntries[0] ?? feed[0] ?? null;
  const selectedDate = selected ? feedDates.find(day => byDate.get(day)?.includes(selected)) ?? date : date;
  const detail = useRecordDetail(selected);
  const { previous, next } = neighborDates(byDate, date, today);
  const focusDate = state?.focusHistoryDate === true;
  const choose = (day: string) => { setParams({ date: day }, { replace: true }); setPicked(null); };
  const chooseInStrip = (day: string) => {
    choose(day);
    if (byDate.get(day)?.length) scrollToDay(day);
    else document.querySelector('[data-scroll-root]')?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const chooseEntry = (day: string, key: string) => {
    if (day !== date) setParams({ date: day }, { replace: true });
    setPicked(key);
    pane.show();
  };
  // Coming from 통계's "학습이력에서 보기": once the week is loaded, its day is at the top.
  const arrived = useRef(false);
  useEffect(() => {
    if (!focusDate || loading || arrived.current) return;
    arrived.current = true;
    if (view === 'week') scrollToDay(date, false);
  }, [focusDate, loading, view, date]);
  const emptyDay = calendarStatus === 'ready' && dayEntries.length === 0 && <EmptyDay date={date} isToday={date === today} previous={previous} next={next}
    onSelect={day => { choose(day); window.setTimeout(() => scrollToDay(day), 0); }}
    onStart={mode => { (mode === 'upper_body' ? monitoring.upper : monitoring.keyboard).start(); setHomeLayout('focus'); navigate(homePath(mode)); }} />;
  const dayList = (day: string) => <RecordDay key={day} date={day} today={today} entries={byDate.get(day) ?? []}
    selectedKey={selected ? entryKey(selected) : null} onSelect={chooseEntry} />;

  return (
    <Page title="학습이력" icon={<CalendarDays size={17} />} sub={periodTitle(view, dates)}
      actions={<>
        <div role="group" aria-label="달력 보기" className="ui-seg">
          {VIEWS.map(item => <button key={item.id} type="button" aria-pressed={view === item.id} onClick={() => setView(item.id)}>{item.name}</button>)}
        </div>
        <button type="button" aria-label="이전 기간" className="ui-btn is-icon" onClick={() => choose(movePeriod(view, date, -1, today))}><ChevronLeft size={16} /></button>
        <button type="button" aria-label="다음 기간" className="ui-btn is-icon" disabled={!canMoveForward(view, date, today)}
          onClick={() => choose(movePeriod(view, date, 1, today))}><ChevronRight size={16} /></button>
      </>}
      pane={{ state: pane, size: 'wide', label: '기록 상세 패널', title: selected ? recordTitle(selected) : '기록 상세',
        sub: selected ? longDate(selectedDate) : undefined,
        children: selected ? <RecordDetail entry={selected} query={detail} />
          : <p className="text-sm text-muted">{calendarStatus === 'loading' ? '기록을 불러오는 중이에요' : '기록을 고르면 여기에 보여요.'}</p> }}>
      <div className="mx-auto max-w-4xl space-y-1">
        {view === 'week'
          ? <WeekStrip days={days} selected={date} recordsStatus={calendarStatus} focusSelected={focusDate} onSelect={chooseInStrip} />
          : <HistoryCalendar header={false} title={periodTitle(view, dates)} days={days} blanks={leadingBlanks(view, dates)} selected={date}
            recordsStatus={calendarStatus} focusSelected={focusDate} canForward={canMoveForward(view, date, today)}
            onSelect={choose} onMove={direction => choose(movePeriod(view, date, direction, today))} />}
        {loading && <p role="status" className="pt-3 text-sm text-muted">
          {[status.history === 'loading' && '상체', status.keyboard === 'loading' && '키보드'].filter(Boolean).join(', ')} 기록을 불러오는 중이에요
        </p>}
        {status.history === 'error' && <div className="pt-3"><SourceError onRetry={retryHistory}
          message={hasLoadedCameraRecords ? '상체 기록 일부를 불러오지 못했어요' : '상체 기록을 불러오지 못했어요'} /></div>}
        {status.keyboard === 'error' && <div className="pt-3"><SourceError onRetry={retryKeyboard} message="키보드 기록을 불러오지 못했어요" /></div>}
        {view === 'month' && !dayEntries.length && <div className="ui-divider"><span>{dayHeading(date, today)}</span></div>}
        {emptyDay && <div className={view === 'week' ? 'pt-3' : ''}>{emptyDay}</div>}
        {feedDates.map(dayList)}
      </div>
    </Page>
  );
};

export default LearningHistory;
