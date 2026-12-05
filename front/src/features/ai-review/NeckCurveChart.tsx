import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FIRST_MINUTES, NECK_BANDS, type CurveRow, type NeckCurve } from './reviewResult';
import './reviewResult.css';

const AVERAGE = 'var(--color-mode-upper)', SESSION = 'var(--color-border-strong)', USUAL = 'var(--color-text-light)';
const [, CAUTION, GOOD] = NECK_BANDS;
const note = { fill: 'var(--color-muted)', fontSize: 11.5, fontWeight: 600 };
/** Names on lines keep a halo of the card colour where other lines cross them. */
const lineNote = { ...note, className: 'review-chart-note' };

/** Minutes since the start: at most six steps of 10, 20, 30, 60 or 120 minutes. */
function minuteTicks(end: number) {
  const step = [10, 20, 30, 60, 120].find(value => end / value <= 6) ?? 240;
  return Array.from({ length: Math.max(1, Math.ceil(end / step)) + 1 }, (_, index) => index * step);
}

/**
 * 측정 시작 후 목 각도 (시안 6): every session of the chosen days in grey, their average in green and 평소 dashed, over
 * the same 좋음·주의 bands as the result table. Older neck scores without the angle conversion are drawn as scores.
 */
export default function NeckCurveChart({ curve, you }: { curve: NeckCurve; you: string }) {
  const unit = curve.estimate ? '°' : '점';
  const text = (value: number) => `${Math.round(value)}${unit}`;
  const values = curve.rows.flatMap(row => [row.average, ...curve.keys.map(key => row[key])]).filter(value => value !== null);
  const low = curve.estimate ? Math.min(20, Math.floor(Math.min(...values, curve.alert.at, curve.usual ?? 55) / 10) * 10) : 0;
  const top = curve.estimate ? GOOD.to : 100;
  const yTicks = curve.estimate ? Array.from({ length: (50 - low) / 10 + 1 }, (_, index) => low + index * 10) : [0, 25, 50, 75, 100];
  const xTicks = minuteTicks(curve.rows.length * 5);
  const sessions = curve.keys.length > 1 ? curve.keys : [];
  const last = curve.rows.findLastIndex(row => row.average !== null);
  const change = curve.first !== null && curve.after !== null ? Math.round(curve.after) - Math.round(curve.first) : null;
  const name = curve.estimate ? '목 각도' : '목 점수';
  const axis = { tickLine: false, axisLine: false, tick: { fill: 'var(--color-muted)', fontSize: 11.5 } };
  const box = ({ active, payload }: { active?: boolean; payload?: readonly { payload?: unknown }[] }) => {
    const row = active ? payload?.[0]?.payload as CurveRow | undefined : undefined;
    if (!row) return null;
    const start = row.minute - 2.5;
    return (
      <div className="rounded-lg border border-border bg-surface px-2 py-1 text-xs shadow">
        <p className="font-semibold text-heading">{`측정 시작 후 ${start}–${start + 5}분`}</p>
        <p className="text-muted">{`${you} 평균 `}<b className="text-heading">{row.average === null ? '—' : text(row.average)}</b></p>
        {curve.usual !== null && <p className="text-muted">평소 <b className="text-heading">{text(curve.usual)}</b></p>}
      </div>
    );
  };
  return (
    <section aria-label={`측정 시작 후 ${name}`} className="review-card space-y-2">
      <h3 className="review-h3">
        <span aria-hidden="true" className="review-dot" style={{ background: AVERAGE }} />{`측정 시작 후 ${name}`}
        {curve.estimate && <span className="review-est">추정 CVA</span>}
      </h3>
      {change !== null && (
        <p className="flex flex-wrap items-baseline gap-2 text-[13px] text-muted">
          <span>{`처음 ${FIRST_MINUTES}분`}</span><b className="text-base font-extrabold text-heading">{text(curve.first!)}</b>
          <span>{`→ ${FIRST_MINUTES}분 이후`}</span><b className="text-base font-extrabold text-heading">{text(curve.after!)}</b>
          <span className={change < 0 ? 'font-bold text-danger-text' : 'font-bold'}>{`${change > 0 ? '+' : change < 0 ? '−' : '±'}${Math.abs(change)}${unit}`}</span>
        </p>
      )}
      <div className="review-legend">
        {sessions.length > 0 && <span><i style={{ borderColor: SESSION }} />{`측정 ${sessions.length}회 각각`}</span>}
        <span><i className="is-bold" style={{ borderColor: AVERAGE }} />{`${you} 평균`}</span>
        {curve.usual !== null && <span><i className="is-dashed" style={{ borderColor: USUAL }} />평소</span>}
      </div>
      <div className="h-64 min-w-0" role="img"
        aria-label={`측정 시작 후 ${name}: ${you} 평균${curve.first === null ? '' : ` 처음 ${FIRST_MINUTES}분 ${text(curve.first)}`}${curve.after === null ? '' : `, ${FIRST_MINUTES}분 이후 ${text(curve.after)}`}${curve.usual === null ? '' : `, 평소 ${text(curve.usual)}`}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={curve.rows} margin={{ top: 8, right: 44, bottom: 0, left: 0 }}>
            {curve.estimate && <ReferenceArea y1={GOOD.from} y2={GOOD.to} fill="var(--color-primary-soft)" fillOpacity={1} ifOverflow="hidden"
              label={{ ...note, value: GOOD.label, position: 'insideRight', fill: 'var(--color-primary-soft-text)' }} />}
            {curve.estimate && <ReferenceArea y1={CAUTION.from} y2={CAUTION.to} fill="var(--color-surface-strong)" fillOpacity={1} ifOverflow="hidden"
              label={{ ...note, value: CAUTION.label, position: 'insideRight' }} />}
            {curve.estimate && <ReferenceArea y1={low} y2={CAUTION.from} fill="transparent" ifOverflow="hidden"
              label={{ ...note, value: NECK_BANDS[0].label, position: 'insideRight' }} />}
            <CartesianGrid vertical={false} stroke="var(--color-track)" />
            <XAxis dataKey="minute" type="number" domain={[0, xTicks[xTicks.length - 1]]} ticks={xTicks} tickFormatter={value => `${value}분`} {...axis} />
            <YAxis domain={[low, top]} ticks={yTicks} tickFormatter={value => `${value}${unit}`} width={40} {...axis} />
            <ReferenceLine y={curve.alert.at} stroke={USUAL} strokeDasharray="4 4" ifOverflow="hidden"
              label={{ ...lineNote, value: `알림 기준 ${curve.alert.score}점`, position: 'insideBottomLeft' }} />
            {curve.usual !== null && <ReferenceLine y={curve.usual} stroke={USUAL} strokeWidth={2} strokeDasharray="5 4" ifOverflow="hidden"
              label={{ ...lineNote, value: '평소', position: 'right' }} />}
            <Tooltip isAnimationActive={false} cursor={{ stroke: 'var(--color-border-strong)' }} content={box} />
            {sessions.map(key => (
              <Line key={key} dataKey={key} type="linear" stroke={SESSION} strokeWidth={1.5} dot={false} activeDot={false}
                connectNulls={false} isAnimationActive={false} />
            ))}
            <Line dataKey="average" type="linear" stroke={AVERAGE} strokeWidth={2.5} dot={false} connectNulls={false} isAnimationActive={false}
              activeDot={{ r: 4.5, fill: AVERAGE, stroke: 'var(--color-surface)', strokeWidth: 2 }}
              label={({ x, y, index }) => index === last && typeof x === 'number' && typeof y === 'number'
                ? <text x={x + 9} y={y + 4} className="review-chart-note" fill="var(--color-heading)" fontSize={12} fontWeight={700}>{you}</text> : null} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
