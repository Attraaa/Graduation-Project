import { useState, type ReactNode } from 'react';
import { CircleAlert, Keyboard, Sparkles, Target, ThumbsUp } from 'lucide-react';
import { minutesText } from '../dashboard/format';
import KeyboardKeyExploration from '../keyboard/KeyboardKeyExploration';
import { exploreKeys } from '../keyboard/keyExploration';
import { percentLabel } from '../statistics/text';
import type { AiReview } from './input';
import NeckCurveChart from './NeckCurveChart';
import ResultRows from './ResultRows';
import type { KeyboardResult, ReviewResult } from './reviewResult';
import './reviewResult.css';

/** The sender line and picture of an app message on the AI 총평 page. */
export function BotMessage({ time, children, label }: { time?: string; children: ReactNode; label: string }) {
  return (
    <article aria-label={label} className="grid grid-cols-[36px_minmax(0,1fr)] gap-x-2.5 py-2">
      <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-lg bg-primary-soft text-primary-soft-text"><Sparkles size={18} /></span>
      <div className="min-w-0 space-y-2">
        <p className="flex flex-wrap items-baseline gap-x-1.5">
          <b className="text-sm font-extrabold text-heading">Moti 총평</b>
          {time && <time className="text-xs text-muted">{time}</time>}
          <span className="ui-badge">앱</span>
        </p>
        {children}
      </div>
    </article>
  );
}

function ListBlock({ title, icon, items }: { title: string; icon: ReactNode; items: string[] }) {
  return (
    <section aria-label={title} className="ui-block space-y-2">
      <h3 className="flex items-center gap-1.5 text-[13px] font-extrabold text-heading"><span aria-hidden="true" className="text-muted">{icon}</span>{title}</h3>
      {items.length ? (
        <ul className="list-disc space-y-1.5 pl-4 text-[13px] leading-relaxed text-heading marker:text-border-strong">
          {items.map(item => <li key={item}>{item}</li>)}
        </ul>
      ) : <p className="text-[13px] text-muted">이번 총평에는 따로 꼽은 내용이 없어요.</p>}
    </section>
  );
}

/**
 * The 학습이력 key heatmap over every press of the chosen days. The most typed key with judged presses starts selected,
 * so the first detail is not a key such as Backspace that has no finger to compare.
 */
function KeyboardCard({ keyboard }: { keyboard: KeyboardResult }) {
  const [selectedKey, setSelectedKey] = useState(() => exploreKeys(keyboard.counts, keyboard.credit)
    .sort((a, b) => Number(b.valid > 0) - Number(a.valid > 0) || b.total - a.total || a.code.localeCompare(b.code))[0]?.code ?? 'KeyF');
  return (
    <section aria-label="키보드" className="review-card space-y-3">
      <h3 className="review-h3"><Keyboard aria-hidden="true" size={16} className="text-mode-keyboard" />키보드</h3>
      <p className="review-kb">
        <span><b>{keyboard.score === null ? '—' : keyboard.score.toFixed(1)}</b>훈련 점수</span>
        <span><b>{percentLabel(keyboard.consistency)}</b>손가락 일관성</span>
        <span><b>{keyboard.judged.toLocaleString('ko-KR')}</b>판정한 입력</span>
      </p>
      <div className="keyboard-record-detail keyboard-record-plain">
        <KeyboardKeyExploration counts={keyboard.counts} nearbyCredit={keyboard.credit} policyVersion={keyboard.policyVersion}
          selectedKey={selectedKey} onSelect={setSelectedKey} />
      </div>
    </section>
  );
}

const sentAt = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? undefined : date.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
};

/**
 * One review as the app's message, laid out as 시안 6 결과표 (2026-12-05): the chosen days' measurement, the server's
 * headline and overall paragraph (it ends with the model's advice), the result table and neck curve made from the
 * records, then strengths, weaknesses, goals and the key heatmap.
 */
export default function ReviewCards({ review, result, title }: { review: AiReview; result: ReviewResult; title: string }) {
  const [overall] = review.sections;
  const { measured } = result;
  const estimate = result.rows.some(row => row.estimate);
  return (
    <BotMessage label="받은 총평" time={sentAt(review.generatedAt)}>
      <div className="review-result space-y-3">
        <header>
          <h2 className="text-lg font-extrabold leading-snug text-heading">{`${title} 결과예요`}</h2>
          {measured && <p className="mt-0.5 text-[13px] text-muted">{[`측정 ${minutesText(measured.minutes * 60_000)}`, `${measured.sessions}회`,
            measured.validRate === null ? '' : `제대로 측정한 시간 ${Math.round(measured.validRate)}%`].filter(Boolean).join(' · ')}</p>}
        </header>
        <section aria-label="총평" className="space-y-1">
          {review.headline && <p className="text-[14.5px] font-extrabold leading-snug text-heading">{review.headline}</p>}
          {overall && <p className="text-[13.5px] leading-relaxed text-heading"><b>{overall.title}</b> · {overall.text}</p>}
        </section>
        {result.rows.length > 0 && <ResultRows rows={result.rows} />}
        {result.curve && <NeckCurveChart curve={result.curve} />}
        <div className="grid gap-2.5 @2xl:grid-cols-3">
          <ListBlock title="잘한 점" icon={<ThumbsUp size={14} />} items={review.strengths} />
          <ListBlock title="아쉬운 점" icon={<CircleAlert size={14} />} items={review.weaknesses} />
          <ListBlock title="다음 목표" icon={<Target size={14} />} items={review.goals} />
        </div>
        {result.keyboard && <KeyboardCard keyboard={result.keyboard} />}
        {review.caution && <p className="text-xs text-muted">{review.caution}</p>}
        {result.rows.length > 0 && <p className="text-xs text-muted">{estimate
          ? '목 각도는 목 점수로 추정한 값이고, 좋음·주의 구간과 평균은 비교를 위한 참고값이에요. 진단이 아니에요.'
          : '좋음·주의 구간과 평균은 비교를 위한 참고값이에요. 진단이 아니에요.'}</p>}
      </div>
    </BotMessage>
  );
}
