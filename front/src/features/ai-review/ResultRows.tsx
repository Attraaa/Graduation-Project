import type { ResultRow } from './reviewResult';
import './reviewResult.css';

const DOT: Record<ResultRow['key'], string> = {
  neck: 'var(--color-mode-upper)', balance: 'var(--color-mode-shoulder)', shoulder: 'var(--color-mode-shoulder)',
  blink: 'var(--color-mode-blink)', longest: 'var(--color-mode-upper)',
};

/** Names near an end of the track open inward; a mark and 평소 close together open away from each other. */
function side(position: number, other: number | null) {
  if (other !== null && Math.abs(position - other) < 16) return position < other ? ' is-end' : ' is-start';
  return position > 88 ? ' is-end' : position < 12 ? ' is-start' : '';
}

function PositionRow({ row, you }: { row: ResultRow; you: string }) {
  const percent = (value: number) => (Math.min(row.max, Math.max(row.min, value)) - row.min) / (row.max - row.min) * 100;
  const left = (value: number) => ({ left: `${percent(value).toFixed(2)}%` });
  const usual = row.usual ? percent(row.usual.at) : null;
  const marks = row.marks.map(mark => percent(mark.at));
  const label = [`${row.name} ${row.valueText}${row.unit}`, row.chip?.text, row.usual?.text].filter(Boolean).join(', ');
  return (
    <div className="review-pos">
      <div className="min-w-0">
        <p className="review-pos-name">
          <span aria-hidden="true" className="review-dot" style={{ background: DOT[row.key] }} />{row.name}
          {row.estimate && <span className="review-est">추정 CVA</span>}
        </p>
        <p className="review-pos-value">{row.valueText}{row.unit && <small>{row.unit}</small>}</p>
        {row.chip && <span className={`review-chip${row.chip.good ? ' is-good' : ''}`}>{row.chip.text}</span>}
        {row.sub && <p className="review-pos-sub">{row.sub}</p>}
      </div>
      <div className="review-scale" role="img" aria-label={label}>
        <div className={`review-you${side(percent(row.value), null)}`} style={left(row.value)}><em>{you}</em><i /></div>
        <div className="review-track">
          {row.bands.map(band => {
            const inside = row.value >= band.from && (row.value < band.to || band.to === row.max);
            const place = inside ? (row.value - band.from) / (band.to - band.from) > 0.5 ? ' is-left' : ' is-right' : '';
            return <span key={band.from} className={`${band.good ? 'is-good' : ''}${place}`} style={{ flex: band.to - band.from }}>{band.label}</span>;
          })}
        </div>
        {row.marks.map((mark, index) => (
          <div key={mark.at} className={`review-mark${mark.align === 'start' ? ' is-start' : side(marks[index], usual)}`} style={left(mark.at)}>
            <i /><span>{mark.label}</span>
          </div>
        ))}
        {row.usual && usual !== null && (
          <div className={`review-usual${side(usual, marks.find(mark => Math.abs(mark - usual) < 16) ?? null)}`} style={left(row.usual.at)}>
            <i /><span>{row.usual.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** 시안 6 결과표: one row per measured value of the chosen days. */
export default function ResultRows({ rows, you }: { rows: ResultRow[]; you: string }) {
  return <section aria-label="결과표" className="review-card is-rows">{rows.map(row => <PositionRow key={row.key} row={row} you={you} />)}</section>;
}
