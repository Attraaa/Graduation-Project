import { useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import motiIconUrl from '../../assets/moti-icon.svg';
import WindowTitleBar from '../../components/layout/WindowTitleBar';
import './auth.css';

/**
 * The frame of the sign-in screens in the app-template look (2026-12-01): one card; the login card has a picture band
 * with the logo on top. Title with its icon, a line under it, the form, and a link at the bottom.
 */
export default function AuthFrame({ title, icon, sub, hero = false, foot, children }: {
  title: string; icon?: ReactNode; sub?: ReactNode; hero?: boolean; foot?: ReactNode; children: ReactNode;
}) {
  // A fixed height that scrolls inside, so the window strip above never scrolls away.
  return <>
    <WindowTitleBar line={false} />
    <div className="auth-page h-screen w-screen">
      <div className="auth-card">
        {hero && <div className="auth-hero" aria-hidden="true"><img src={motiIconUrl} alt="" draggable={false} /></div>}
        <div className="auth-in">
          <h1>{icon}{title}</h1>
          {sub && <p className="auth-sub">{sub}</p>}
          {children}
          {foot && <p className="auth-foot">{foot}</p>}
        </div>
      </div>
    </div>
  </>;
}

/** A six-digit code as six boxes. The real input lies over them, so typing, pasting and screen readers all use it. */
export function CodeInput({ label, value, onChange, id, autoFocus, describedBy }: {
  label: string; value: string; onChange: (value: string) => void; id?: string; autoFocus?: boolean; describedBy?: string;
}) {
  const [focused, setFocused] = useState(false);
  const digits = value.slice(0, 6);
  return (
    <label className="auth-field"><span>{label}</span>
      <span className="code-input">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} aria-hidden="true" data-active={focused && index === Math.min(digits.length, 5)}>{digits[index] ?? ''}</span>
        ))}
        <input id={id} type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus={autoFocus} required
          aria-describedby={describedBy} value={value} onChange={event => onChange(event.target.value.replace(/\D/g, ''))}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
      </span>
    </label>
  );
}

/** "1 인증 코드 받기 — 2 코드 확인 — 3 비밀번호 바꾸기" for the password reset; finished steps show a check. */
export function Steps({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol aria-label="진행 단계" className="auth-steps">
      {steps.map((step, index) => (
        <li key={step} aria-current={index === current ? 'step' : undefined} data-done={index < current}>
          <b>{index < current ? <Check size={11} strokeWidth={3} aria-hidden="true" /> : index + 1}</b><span>{step}</span>
        </li>
      ))}
    </ol>
  );
}
