import type { ReactNode } from 'react';
import { CircleAlert, Sparkles, Target, ThumbsUp } from 'lucide-react';
import type { AiReview, AiReviewSection } from './input';

const AREA_COLOR: Record<AiReviewSection['key'], string> = {
  overall: 'var(--color-border-strong)', upper: 'var(--color-mode-upper)', keyboard: 'var(--color-mode-keyboard)', eye: 'var(--color-mode-eye)',
};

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

const sentAt = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? undefined : date.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
};

/**
 * One review as the app's message (Slack layout, 2026-12-01): the headline and the overall paragraph, a paragraph per
 * measured area with its colour bar, then strengths, weaknesses and goals.
 */
export default function ReviewCards({ review }: { review: AiReview }) {
  const [overall, ...areas] = review.sections;
  return (
    <BotMessage label="받은 총평" time={sentAt(review.generatedAt)}>
      <section aria-label="총평" className="space-y-1">
        {review.headline && <h2 className="text-[15.5px] font-extrabold leading-snug text-heading">{review.headline}</h2>}
        {overall && <p className="text-[13.5px] leading-relaxed text-heading"><b>{overall.title}</b> · {overall.text}</p>}
      </section>
      {areas.map(area => (
        <section key={area.key} aria-label={area.title} className="border-l-4 py-0.5 pl-3" style={{ borderColor: AREA_COLOR[area.key] }}>
          <h3 className="text-[13px] font-extrabold text-heading">{area.title}</h3>
          <p className="whitespace-pre-line text-[13px] leading-relaxed text-heading">{area.text}</p>
        </section>
      ))}
      <div className="grid gap-2.5 @2xl:grid-cols-3">
        <ListBlock title="잘한 점" icon={<ThumbsUp size={14} />} items={review.strengths} />
        <ListBlock title="아쉬운 점" icon={<CircleAlert size={14} />} items={review.weaknesses} />
        <ListBlock title="다음 목표" icon={<Target size={14} />} items={review.goals} />
      </div>
      {review.caution && <p className="text-xs text-muted">{review.caution}</p>}
    </BotMessage>
  );
}
