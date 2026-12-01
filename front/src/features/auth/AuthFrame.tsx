import { useState, type ReactNode } from 'react';
import motiIconUrl from '../../assets/moti-icon.svg';
import './auth.css';

/** The frame of the sign-in screens: logo, large title, a line under it, the form and the link at the bottom. */
export default function AuthFrame({ title, sub, foot, children }: { title: string; sub?: ReactNode; foot?: ReactNode; children: ReactNode }) {
  return (
    // A fixed height that scrolls inside, so the window title bar above never scrolls away.
    <div className="auth-page h-screen w-screen">
      <div className="auth-logo"><img src={motiIconUrl} alt="" draggable={false} />Moti</div>
      <h1>{title}</h1>
      {sub && <p className="auth-sub">{sub}</p>}
      <div className="auth-body">{children}</div>
      {foot && <p className="auth-foot">{foot}</p>}
    </div>
  );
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

/** "1 인증 코드 받기 · 2 코드 확인 · 3 새 비밀번호" for the password reset. */
export function Steps({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol aria-label="진행 단계" className="auth-steps">
      {steps.map((step, index) => (
        <li key={step} aria-current={index === current ? 'step' : undefined} data-done={index < current}><b>{index + 1}</b>{step}</li>
      ))}
    </ol>
  );
}
