import type { ReactNode } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import ModalFrame from '../../components/dialog/ModalFrame';

export const INPUT = 'ui-input';
export const BUTTON = 'ui-btn is-lg';
export const BUTTON_STRONG = 'ui-btn is-lg is-primary';
export const BUTTON_DANGER = 'ui-btn is-lg is-danger';
// Written out in full: Tailwind only generates classes it can read as plain text.
const RANGE = 'block h-2 w-full cursor-pointer appearance-none rounded-full'
  + ' [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none'
  + ' [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-mode-upper'
  + ' [&::-webkit-slider-thumb]:bg-[#fff] [&::-webkit-slider-thumb]:shadow';

/** A group of rows in 환경설정, separated from the next by a line. */
export function SettingsGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-b border-border pb-4 last:border-b-0 last:pb-0">
      {title && <h4 className="text-[13.5px] font-extrabold text-heading">{title}</h4>}
      {children}
    </div>
  );
}

/** One setting: its name and a short line on the left, the control on the right. */
export function SettingRow({ title, detail, children }: { title: string; detail?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <p className="text-[13.5px] font-bold text-heading">{title}</p>
        {detail && <p className="text-xs text-muted">{detail}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">{children}</div>
    </div>
  );
}

/**
 * A form window over 환경설정 (or any page), in the same frame as the app dialog. Escape or the close button cancels.
 * It sits below the dialog layer, so close it before showing a notice.
 */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <ModalFrame aria-label={title} onDismiss={onClose}>
      <header className="modal-head">
        <h2>{title}</h2>
        <button type="button" onClick={onClose} aria-label="닫기" className="ui-btn is-ghost is-icon"><X size={18} /></button>
      </header>
      <div className="modal-body space-y-4 pb-5">{children}</div>
    </ModalFrame>
  );
}

/** A small caption above its control. Pass `htmlFor` when the control is a single input. */
export function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      {htmlFor
        ? <label htmlFor={htmlFor} className="block text-[13px] font-bold text-heading">{label}</label>
        : <p className="text-[13px] font-bold text-heading">{label}</p>}
      {children}
    </div>
  );
}

/** Same look as the period and calendar switches on the statistics and history screens. */
export function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string; options: readonly { id: T; name: string }[]; value: T; onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="ui-seg">
      {options.map(option => (
        <button key={option.id} type="button" aria-pressed={value === option.id} onClick={() => onChange(option.id)}>{option.name}</button>
      ))}
    </div>
  );
}

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={`flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${checked ? 'bg-primary' : 'bg-border-strong'}`}>
      <span aria-hidden="true" className={`h-5 w-5 rounded-full bg-[#fff] shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </button>
  );
}

/** − value +: moves to the next of `steps` below or above the value (a value between steps moves to the nearest one). */
export function Stepper({ label, value, steps, unit, onChange }: {
  label: string; value: number; steps: readonly number[]; unit: string; onChange: (value: number) => void;
}) {
  const lower = steps.filter(step => step < value).at(-1);
  const higher = steps.find(step => step > value);
  const button = 'flex h-full w-8 cursor-pointer items-center justify-center text-muted transition hover:text-heading disabled:cursor-default disabled:opacity-30';
  return (
    <div role="group" aria-label={label} className="inline-flex h-8 shrink-0 items-center rounded-md border border-border-strong bg-surface">
      <button type="button" aria-label={`${label} 낮추기`} disabled={lower === undefined} onClick={() => { if (lower !== undefined) onChange(lower); }}
        className={`${button} rounded-l-md`}><Minus size={14} /></button>
      <output aria-live="polite" className="min-w-11 text-center text-sm font-bold tabular-nums text-heading">{value}{unit}</output>
      <button type="button" aria-label={`${label} 높이기`} disabled={higher === undefined} onClick={() => { if (higher !== undefined) onChange(higher); }}
        className={`${button} rounded-r-md`}><Plus size={14} /></button>
    </div>
  );
}

/** A range with its value and end labels (restored 2026-12-05 for 기준 CVA). The filled part follows the 20px thumb's centre. */
export function Slider({ id, label, valueText, min, max, step = 1, minLabel, maxLabel, value, onChange }: {
  id: string; label: string; valueText: string; min: number; max: number; step?: number; minLabel: string; maxLabel: string;
  value: number; onChange: (value: number) => void;
}) {
  const ratio = (value - min) / (max - min);
  const stop = `calc(${ratio * 100}% + ${(0.5 - ratio) * 20}px)`;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13.5px] font-bold text-heading">{label}</label>
        <output htmlFor={id} className="rounded-md bg-mode-upper-soft px-1.5 py-0.5 text-xs font-bold tabular-nums text-heading">{valueText}</output>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={event => onChange(Number(event.target.value))}
        style={{ background: `linear-gradient(to right, var(--color-mode-upper) ${stop}, var(--color-track) ${stop})` }}
        className={RANGE} />
      <div className="flex justify-between text-xs text-muted"><span>{minLabel}</span><span>{maxLabel}</span></div>
    </div>
  );
}
