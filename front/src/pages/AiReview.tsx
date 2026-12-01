import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, LoaderCircle, Sparkles } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { MAX_REVIEW_DAYS } from '../../../database/localReview';
import Page from '../components/layout/Page';
import { usePane } from '../components/layout/pane';
import { requestAiReview } from '../features/ai-review/api';
import { inputRows } from '../features/ai-review/input';
import type { AiReview as Review } from '../features/ai-review/input';
import ReviewCards, { BotMessage } from '../features/ai-review/ReviewCards';
import { SourceError } from '../features/dashboard/SourceState';
import { longDate, monthDayText } from '../features/dashboard/format';
import { pastDateOrNull, shiftDate } from '../features/dashboard/summary';
import { calendarDays, canMoveForward, leadingBlanks, movePeriod, periodTitle, visibleDates } from '../features/history/calendar';
import HistoryCalendar from '../features/history/HistoryCalendar';
import { useHistoryData } from '../features/history/useHistoryData';
import { todayDateKey } from '../features/records/views';
import { useReviewInput } from '../features/ai-review/useReviewInput';
import NearbyHospitals from '../features/hospitals/NearbyHospitals';

const DOTS = { upper: 'bg-mode-upper', eye: 'bg-mode-eye', keyboard: 'bg-mode-keyboard' };
type Result = { key: string } & ({ status: 'loading' } | { status: 'done'; review: Review } | { status: 'error'; message: string });

/**
 * AI 총평 (Slack layout, 2026-12-01): the review arrives as the app's message, the records to send sit where Slack
 * has its message box with the day range (a month calendar opens above it, 1–7 days as before), and 주변 병원 찾기
 * stays in the right pane.
 */
export default function AiReview() {
  const today = todayDateKey();
  const [params, setParams] = useSearchParams();
  const from = pastDateOrNull(params.get('date'), today) ?? today;
  const end = pastDateOrNull(params.get('to'), today);
  const to = end && end >= from && end <= shiftDate(from, MAX_REVIEW_DAYS - 1) ? end : from;
  const [visibleMonth, setVisibleMonth] = useState<string | null>(null);
  const [rangeStart, setRangeStart] = useState<string | null>(null);
  const [rangeError, setRangeError] = useState(false);
  const [picking, setPicking] = useState(false);
  const choosingEnd = rangeStart === from && from === to;
  const month = visibleMonth ?? to;
  const dates = visibleDates('month', month);
  const { byDate, status } = useHistoryData('month', month, today);
  const calendarStatus = status.history === 'loading' || status.keyboard === 'loading' ? 'loading'
    : status.history === 'ready' && status.keyboard === 'ready' ? 'ready' : 'error';
  const { owner, input, days, loading, failed, retry } = useReviewInput(from, to);
  const [result, setResult] = useState<Result | null>(null);
  const pending = useRef<AbortController | null>(null);
  const picker = useRef<HTMLDivElement>(null);
  const pickerButton = useRef<HTMLButtonElement>(null);
  const pane = usePane('review');
  const key = `${owner}:${from}:${to}`;
  useEffect(() => () => { pending.current?.abort(); pending.current = null; }, [key]);
  const shown = result?.key === key ? result : null;
  const generating = shown?.status === 'loading';
  const selectedDates = from === to ? longDate(from) : `${monthDayText(from)} ~ ${monthDayText(to)}`;

  // The calendar closes on Escape or a press outside it, like a menu.
  useEffect(() => {
    if (!picking) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key !== 'Escape' : picker.current?.contains(event.target as Node) || pickerButton.current?.contains(event.target as Node)) return;
      setPicking(false);
      if (event instanceof KeyboardEvent) pickerButton.current?.focus();
    };
    document.addEventListener('keydown', close);
    document.addEventListener('pointerdown', close);
    return () => { document.removeEventListener('keydown', close); document.removeEventListener('pointerdown', close); };
  }, [picking]);

  const chooseDate = (next: string) => {
    const [start, finish] = choosingEnd ? [from, next].sort() : [next, next];
    if (finish > shiftDate(start, MAX_REVIEW_DAYS - 1)) {
      setRangeError(true);
      return;
    }
    setRangeStart(choosingEnd ? null : next);
    setRangeError(false);
    setVisibleMonth(next);
    if (choosingEnd) setPicking(false);
    if (start !== from || finish !== to) {
      setParams(start === finish ? { date: start } : { date: start, to: finish }, { replace: true });
      setResult(null);
    }
  };

  const generate = async () => {
    if (!input || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setResult({ key, status: 'loading' });
    try {
      const review = await requestAiReview(input, controller.signal);
      if (!controller.signal.aborted) setResult({ key, status: 'done', review });
    } catch (error) {
      if (!controller.signal.aborted) setResult({ key, status: 'error', message: error instanceof Error ? error.message : 'AI 총평을 만들지 못했어요.' });
    } finally { if (pending.current === controller) pending.current = null; }
  };

  const composer = <div className="relative mx-4 mb-3.5 mt-2.5">
    {picking && <div ref={picker} role="dialog" aria-label="총평 날짜 고르기"
      className="absolute bottom-full left-0 z-20 mb-2 w-[min(440px,100%)] space-y-2 rounded-xl border border-border bg-surface p-2 shadow-2xl">
      <HistoryCalendar title={periodTitle('month', dates)} days={calendarDays(dates, byDate, today)}
        blanks={leadingBlanks('month', dates)} selected={from} rangeEnd={to} recordsStatus={calendarStatus}
        canForward={canMoveForward('month', month, today)} onSelect={chooseDate}
        onMove={direction => setVisibleMonth(movePeriod('month', month, direction, today))} />
      <div className="flex items-center justify-between gap-2 px-1">
        <p role={rangeError ? 'alert' : undefined} className={`text-xs ${rangeError ? 'font-bold text-danger-text' : 'text-muted'}`}>
          {rangeError ? '최대 7일까지 선택할 수 있어요.' : choosingEnd
            ? '종료일을 선택하거나 선택한 하루의 총평을 받아보세요.'
            : '두 날짜를 선택하면 최대 7일까지 함께 볼 수 있어요.'}
        </p>
        <button type="button" className="ui-btn is-sm" onClick={() => { setPicking(false); pickerButton.current?.focus(); }}>닫기</button>
      </div>
    </div>}
    <section aria-label="선택한 날짜의 측정 기록" className="overflow-hidden rounded-[10px] border border-border-strong bg-surface">
      <div className="max-h-40 space-y-2 overflow-y-auto px-3 py-2.5">
        <h2 className="text-[12.5px] font-extrabold text-heading">{`보낼 기록 · ${selectedDates}`}</h2>
        {loading ? <p role="status" className="flex items-center gap-2 text-sm text-muted"><LoaderCircle size={15} aria-hidden="true" className="motion-safe:animate-spin" />기록 불러오는 중</p>
          : failed ? <SourceError onRetry={retry} />
          : input ? days.map(day => (
            <div key={day.date} className="space-y-1">
              {from !== to && <h3 className="text-xs font-bold text-muted">{longDate(day.date)}</h3>}
              <ul className="space-y-1">
                {inputRows(day).map(row => (
                  <li key={row.mode} className="flex gap-2 text-[13px] text-heading">
                    <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOTS[row.mode]}`} />
                    <span><span className="font-bold">{row.name}</span>{` · ${row.text}`}</span>
                  </li>
                ))}
              </ul>
            </div>
          )) : <p className="text-sm text-muted">{from === to ? '이 날짜에 측정한 기록이 없어요.' : '선택한 기간에 측정한 기록이 없어요.'}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-border bg-surface-muted px-2 py-1.5">
        <button ref={pickerButton} type="button" className="ui-btn" aria-expanded={picking} aria-haspopup="dialog" onClick={() => setPicking(open => !open)}>
          <CalendarDays size={15} />{selectedDates}<ChevronDown size={14} className="text-muted" />
        </button>
        <button type="button" className="ui-btn is-primary ml-auto" disabled={!input || loading || generating} aria-busy={generating} onClick={() => void generate()}>
          <Sparkles aria-hidden="true" size={15} />{shown?.status === 'done' ? '다시 받기' : '총평 받기'}
        </button>
      </div>
    </section>
  </div>;

  return (
    <Page title="AI 총평" icon={<Sparkles size={17} />} sub="기록으로 앱이 계산한 숫자에 습관 제안을 붙여요" foot={composer}
      pane={{ state: pane, label: '주변 병원 찾기 패널', title: '주변 병원 찾기', children: <NearbyHospitals /> }}>
      <div className="mx-auto flex min-h-full max-w-4xl flex-col justify-end">
        <div className="ui-divider"><span>{selectedDates}</span></div>
        {shown?.status === 'done' ? <ReviewCards review={shown.review} />
          : shown?.status === 'loading' ? <BotMessage label="총평 작성 중"><p role="status" className="flex items-center gap-2 text-sm text-muted">
            <LoaderCircle size={16} aria-hidden="true" className="motion-safe:animate-spin" />총평 작성 중</p></BotMessage>
          : shown?.status === 'error' ? <BotMessage label="총평 오류"><div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-heading">
            <span>{shown.message}</span>
            <button type="button" className="ui-btn is-sm" disabled={!input} onClick={() => void generate()}>다시 시도</button>
          </div></BotMessage>
          : <BotMessage label="안내"><p className="text-[13.5px] text-heading">아래에서 날짜를 고르고 <b>총평 받기</b>를 누르면 그 기간의 기록으로 총평을 보내 드려요.</p></BotMessage>}
      </div>
    </Page>
  );
}
