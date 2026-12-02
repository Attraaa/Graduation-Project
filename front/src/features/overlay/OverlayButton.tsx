import { useRef, useState } from 'react';
import { PanelsTopLeft } from 'lucide-react';

/** "오버레이 열기" in the sidebar's 도구 group (the overlay window chosen on 2026-11-21; "미니 바 열기" until 2026-12-02). Desktop app only. */
export default function OverlayButton() {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  if (!window.motiDesktop) return null;
  const open = async () => {
    if (pending.current) return;
    if (document.querySelector('dialog[open]')) { setError('열린 입력 창을 먼저 닫아 주세요.'); return; }
    pending.current = true; setBusy(true); setError('');
    try { await window.motiDesktop!.open(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '오버레이를 열지 못했어요.'); }
    finally { pending.current = false; setBusy(false); }
  };
  return <>
    <button type="button" className="sb-item" disabled={busy} onClick={() => { void open(); }}>
      <PanelsTopLeft size={18} /><span>{busy ? '여는 중…' : '오버레이 열기'}</span>
    </button>
    {error && <p role="alert" className="sb-error">{error}</p>}
  </>;
}
