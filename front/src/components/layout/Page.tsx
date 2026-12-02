import { useEffect, useId, useLayoutEffect, useRef, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import { PanelRightClose, PanelRightOpen, X } from 'lucide-react';
import { clampPane, paneLimits, type LiveWidth, type PaneDrag, type PaneSize, type PaneState } from './pane';

export interface PaneProps {
  state: PaneState;
  title: ReactNode;
  /** Small second line under the title. */
  sub?: ReactNode;
  /** Name of the header button that opens and closes the pane. */
  label: string;
  size?: PaneSize;
  /** The pane's edge can be dragged (home, 2026-12-02): the screen's usePaneDrag, which also snaps it (pane.ts). */
  resize?: PaneDrag;
  children: ReactNode;
}

const NO_DRAG: LiveWidth = { get: () => null, subscribe: () => () => {} };

/**
 * One screen of the app (Slack layout): a header with the title and actions, optional tabs, the body, an optional
 * footer and the right pane. The body is the scrolling element (`data-scroll-root`).
 */
export default function Page({ title, icon, sub, actions, tabs, pane, foot, fixed = false, children }: {
  title: ReactNode; icon?: ReactNode; sub?: ReactNode; actions?: ReactNode; tabs?: ReactNode; pane?: PaneProps;
  foot?: ReactNode; fixed?: boolean; children: ReactNode;
}) {
  const page = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const paneId = useId();
  const size = pane?.size ?? 'normal';
  const measure = pane?.state.measure;
  useLayoutEffect(() => {
    const element = page.current;
    if (!element || !measure) return;
    // Measured before the first paint, so a press right after the page opens already knows whether the pane is a
    // drawer; the observer follows later resizes.
    measure(element.getBoundingClientRect().width, size);
    const observer = new ResizeObserver(([entry]) => measure(entry.contentRect.width, size));
    observer.observe(element);
    return () => observer.disconnect();
  }, [measure, size]);
  const overlayOpen = !!pane?.state.open && pane.state.overlay;
  const hide = useRef(pane?.state.hide);
  // Over the body the pane takes focus like a drawer, and closing it gives focus back to where it was opened from.
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => { hide.current = pane?.state.hide; });
  const giveBack = () => {
    const target = opener.current?.isConnected && opener.current.getClientRects().length ? opener.current : toggle.current;
    opener.current = null;
    target?.focus();
  };
  useEffect(() => {
    if (!overlayOpen) return;
    opener.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    close.current?.focus();
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      hide.current?.();
      giveBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [overlayOpen]);

  // Beside the body a resizable pane shows its dragged width within the limits (while dragged, the live width); over
  // the body (drawer) its default.
  const limits = paneLimits(size, pane?.state.width ?? 0, pane?.resize?.wide);
  const resizable = !!pane?.resize && pane.state.open && !pane.state.overlay;
  const shown = resizable && pane.state.custom !== null ? clampPane(pane.state.custom, limits) : limits.base;
  const live = pane?.resize?.live ?? NO_DRAG;
  const dragged = useSyncExternalStore(live.subscribe, live.get);
  // A vertical splitter: left makes the pane wider, right narrower (Shift: larger steps), Home and End its narrowest
  // and widest. The keys stay within the limits and do not snap; closing it and 나란히 보기 have their own buttons.
  const edgeKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 64 : 16;
    const next = event.key === 'ArrowLeft' ? shown + step : event.key === 'ArrowRight' ? shown - step
      : event.key === 'Home' ? limits.min : event.key === 'End' ? limits.max : null;
    if (next === null || !pane) return;
    event.preventDefault();
    pane.state.resize(clampPane(next, limits));
  };

  const toggleButton = pane && <button ref={toggle} type="button" className="ui-btn is-ghost is-icon" aria-controls={pane.state.open ? paneId : undefined}
    aria-expanded={pane.state.open} aria-label={pane.label} title={pane.label} onClick={pane.state.toggle}>
    {pane.state.open ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}
  </button>;
  return (
    <div ref={page} className="page" data-pane-mode={pane?.state.overlay ? 'overlay' : 'inline'}
      style={pane ? { ['--pane-w' as string]: `${dragged ?? shown}px` } : undefined}>
      <div className="page-main">
        <header className="page-head">
          <h1>{icon}{title}</h1>
          {sub && <span className="page-sub">{sub}</span>}
          {(actions || toggleButton) && <div className="page-actions">{actions}{toggleButton}</div>}
        </header>
        {tabs && <div className="page-tabs">{tabs}</div>}
        <div className={`page-body${fixed ? ' is-fixed' : ''}`} data-scroll-root>{children}</div>
        {foot && <div className="page-foot">{foot}</div>}
      </div>
      {overlayOpen && <div className="page-scrim" aria-hidden="true" onClick={() => { pane.state.hide(); giveBack(); }} />}
      {pane?.state.open && <aside id={paneId} className="page-pane" aria-label={pane.label}>
        {resizable && <div role="separator" tabIndex={0} aria-orientation="vertical" aria-controls={paneId} aria-label={`${pane.label} 너비`}
          aria-valuemin={limits.min} aria-valuemax={limits.max} aria-valuenow={dragged ?? shown} title="끌어서 너비 조절"
          className="pane-edge" onPointerDown={event => pane.resize?.begin(event, shown)} onKeyDown={edgeKey} />}
        <header className="pane-head">
          <div><h2>{pane.title}</h2>{pane.sub && <small>{pane.sub}</small>}</div>
          <button ref={close} type="button" className="ui-btn is-ghost is-icon" aria-label={`${pane.label} 닫기`} title="닫기"
            onClick={() => { pane.state.hide(); if (pane.state.overlay) giveBack(); else toggle.current?.focus(); }}><X size={18} /></button>
        </header>
        <div className="pane-body">{pane.children}</div>
      </aside>}
    </div>
  );
}
