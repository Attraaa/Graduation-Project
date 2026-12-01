import type { ReactNode } from 'react';
import type { TileChip } from './text';

/** One number: label, big value with a small unit, then a comparison chip and/or a detail line. */
export default function StatTile({ label, value, unit, chip, detail }: {
  label: string; value: string; unit?: string; chip?: TileChip | null; detail?: ReactNode;
}) {
  const missing = value === '—';
  return (
    <section aria-label={label} className="flex min-w-0 flex-col gap-1 rounded-[10px] border border-border bg-surface px-3.5 py-3">
      <h3 className="text-xs font-bold text-muted">{label}</h3>
      <p className="flex items-baseline gap-1">
        <span className="text-[28px] font-extrabold leading-9 tabular-nums text-heading">{value}</span>
        {unit && !missing && <span className="text-sm text-muted">{unit}</span>}
      </p>
      {chip && (
        <span className={`w-fit rounded px-1.5 py-0.5 text-xs font-bold text-heading ${chip.tone === 'good' ? 'bg-mode-upper-soft' : 'bg-track'}`}>
          {chip.text}
        </span>
      )}
      {detail && <p className="text-xs text-muted">{detail}</p>}
    </section>
  );
}
