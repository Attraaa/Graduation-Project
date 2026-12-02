import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { PanelLeftOpen } from 'lucide-react';
import Sidebar from '../Sidebar';
import WindowTitleBar from './WindowTitleBar';
import { readPreference, writePreference } from '../../utils/localPreferences';
import './shell.css';

const SIDEBAR_KEY = 'postureAI.sidebar';

/**
 * The signed-in frame (2026-12-02): the sidebar runs from the top of the window to the bottom, and the page column holds
 * the window strip (the row of the native caption buttons) above the page. The sidebar slides out with the button in its
 * top row and comes back with the one at the left of the strip; the choice is kept on this device. Focus moves to the
 * button that took the place of the one pressed.
 */
export default function AppFrame({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(() => readPreference(SIDEBAR_KEY) !== 'closed');
  const moveFocus = useRef(false);
  const toggle = useCallback(() => {
    const next = !open;
    moveFocus.current = true;
    setOpen(next);
    writePreference(SIDEBAR_KEY, next ? 'open' : 'closed');
  }, [open]);
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    document.getElementById(open ? 'sidebar-hide' : 'sidebar-show')?.focus();
  }, [open]);
  return (
    <div className="app-shell" data-sidebar={open ? 'open' : 'closed'}>
      <Sidebar onHide={toggle} />
      <div className="app-column">
        <WindowTitleBar>
          {!open && <button id="sidebar-show" type="button" className="sb-toggle" aria-controls="app-sidebar" aria-expanded="false"
            aria-label="사이드바 열기" title="사이드바 열기" onClick={toggle}><PanelLeftOpen size={17} /></button>}
        </WindowTitleBar>
        <main className="app-content" data-focus-region>{children}</main>
      </div>
    </div>
  );
}
