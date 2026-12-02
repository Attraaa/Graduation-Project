import type { ReactNode } from 'react';
import './windowTitleBar.css';

/**
 * The desktop app's top row under the native caption buttons, for moving the window. It has no icon or title since
 * 2026-12-02. With `children` (the sidebar's open button) it also shows in a browser, which has no caption buttons.
 * `line={false}` leaves out the line under it (the sign-in screens, 2026-12-02), so it runs into the white page.
 */
export default function WindowTitleBar({ children, line = true }: { children?: ReactNode; line?: boolean }) {
  if (!window.motiWindow && !children) return null;
  return <div className={line ? 'window-titlebar' : 'window-titlebar is-plain'}>{children}</div>;
}
