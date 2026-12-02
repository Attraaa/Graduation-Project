import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Columns2, Square } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import Page from '../components/layout/Page';
import { usePane, usePaneDrag, type PaneDock, type PaneDrag } from '../components/layout/pane';
import { CameraButton, KeyboardCard, ModeIcon, ModeMetrics, RecaptureButton, UpperCard } from '../features/dashboard/ModeCards';
import { homeFocus, homePath, setHomeLayout, useHomeLayout } from '../features/dashboard/homeView';
import CameraGuidance from '../features/posture/CameraGuidance';
import KeyboardGuidance from '../features/session/KeyboardGuidance';
import LiveScoreChart from '../features/session/LiveScoreChart';
import MonitoringPreview from '../features/session/MonitoringPreview';
import SessionActions from '../features/session/SessionActions';
import SessionStatus from '../features/session/SessionStatus';
import { useEndMeasurement } from '../features/session/measurementEndContext';
import { useMonitoring } from '../features/session/monitoringContext';
import { modeName, otherMode, type MonitoringMode } from '../features/session/modes';
import '../features/dashboard/dashboard.css';

const SUB = { upper_body: '목 · 좌우 균형 · 깜빡임', keyboard: '권장 손가락 판정' };
const Guidance = ({ mode }: { mode: MonitoringMode }) => mode === 'upper_body' ? <CameraGuidance /> : <KeyboardGuidance />;

/**
 * The bar above the camera in 하나씩 보기 (2026-12-02; at the bottom, where Slack has its message box, before): state and
 * time (the header names the mode), then the controls. When the window is narrow the buttons move to a second line
 * instead of cutting the state short.
 */
function ControlBar({ mode }: { mode: MonitoringMode }) {
  const end = useEndMeasurement();
  return <div className="home-controls @container/monitor">
    <div className="home-controls-state"><SessionStatus modeId={mode} /></div>
    <div className="home-controls-actions">
      <SessionActions modeId={mode} onStop={end} />
      <RecaptureButton mode={mode} />
    </div>
  </div>;
}

/** The other mode in the right pane: its state, controls, a small camera view and its numbers. */
function OtherMode({ mode }: { mode: MonitoringMode }) {
  const navigate = useNavigate();
  const end = useEndMeasurement();
  const name = modeName(mode);
  return <>
    <section id={`dashboard-${mode}`} aria-label={`${name} 모니터링`} className={`home-other @container/monitor${mode === 'keyboard' ? ' is-keyboard' : ''}`}>
      <header>
        <b><i aria-hidden="true" />{name}</b>
        <SessionStatus modeId={mode} />
        <div><SessionActions modeId={mode} onStop={end} /></div>
      </header>
      <MonitoringPreview modeId={mode}><Guidance mode={mode} /></MonitoringPreview>
      <div className="home-other-metrics @container"><ModeMetrics mode={mode} /></div>
    </section>
    <button type="button" className="ui-btn is-wide" onClick={() => navigate(homePath(mode))}>{name} 크게 보기</button>
  </>;
}

/**
 * The column of 하나씩 보기 (2026-12-02, 시안 B): as wide as the camera picture, 16:9 at the height the camera box gets,
 * but at least 880 px, and in the middle, so a full-screen window has margins at the sides instead of dark bands beside
 * the picture (dashboard.css). The height follows the window, so the width is measured from the box and set a frame
 * later, where the observer does not see its own change.
 */
function FocusColumn({ mode, children }: { mode: MonitoringMode; children: ReactNode }) {
  const column = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const element = column.current, camera = element?.querySelector<HTMLElement>(':scope > .monitoring-preview');
    if (!element || !camera) return;
    let frame = 0;
    const fit = () => element.style.setProperty('--camera-w', `${Math.round(camera.getBoundingClientRect().height * 16 / 9)}px`);
    fit();
    const observer = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit); });
    observer.observe(camera);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);
  return <section ref={column} id={`dashboard-${mode}`} aria-label={`${modeName(mode)} 모니터링`} className="home-focus">{children}</section>;
}

/**
 * 나란히 보기 with the mode that was large on the left (2026-12-02), so a pane dragged to the middle keeps both where they
 * were. The line between the two is the pane's edge at its widest: dragged right it stays put until it is pulled loose,
 * then the right one becomes the pane under the pointer and, pushed on to the right edge, closes (usePaneDrag). Pointer
 * only; the header's 하나씩 보기 does the same from the keyboard.
 */
function SplitView({ drag, children }: { drag: PaneDrag; children: ReactNode }) {
  return <div className="home-split">
    {children}
    <div aria-hidden="true" className="home-split-edge" title="끌어서 하나씩 보기" onPointerDown={event => drag.begin(event)} />
  </div>;
}

/**
 * 학습(홈), Slack layout (2026-12-01). 하나씩 보기: the chosen mode large (controls, camera, scores, the last 5 minutes; a
 * column as wide as the camera picture since 2026-12-02) and the other mode in the right pane, whose edge drags (2026-12-02) and snaps while dragged: at about half the page to
 * 나란히 보기, past its narrowest closed. 나란히 보기: both modes in two columns (시안 27). Past scores are in 통계 and each
 * day's records in 학습이력.
 */
const Dashboard = () => {
  const { upper, keyboard } = useMonitoring();
  const { search } = useLocation();
  const end = useEndMeasurement();
  const layout = useHomeLayout();
  const pane = usePane('home');
  const mode = homeFocus(search, upper.controls.isRunning, keyboard.controls.isRunning);
  const other = otherMode(mode);
  // One drag moves between the closed pane, the pane and 나란히 보기 as it crosses their snap points.
  const dock: PaneDock = layout === 'split' ? 'wide' : pane.open ? 'pane' : 'closed';
  const drag = usePaneDrag('monitor', dock, (next, pageWidth) => {
    if (next === 'wide') { setHomeLayout('split'); return; }
    pane.measure(pageWidth, 'monitor');
    if (next === 'pane') pane.show(); else pane.hide();
    setHomeLayout('focus');
  }, pane.resize);
  if (layout === 'split') {
    const cards = {
      upper_body: <UpperCard key="upper_body" className="dashboard-card" onStop={end} chart={<LiveScoreChart points={upper.trend} />} />,
      keyboard: <KeyboardCard key="keyboard" className="dashboard-card" onStop={end} chart={<LiveScoreChart points={keyboard.trend} keyboard />} />,
    };
    return <Page title="나란히 보기" icon={<Columns2 size={17} />} sub="상체와 키보드를 같은 크기로" fixed
      actions={<button type="button" className="ui-btn" onClick={() => setHomeLayout('focus')}><Square size={14} />하나씩 보기</button>}>
      <h2 className="sr-only">학습</h2>
      <SplitView drag={drag}>{cards[mode]}{cards[other]}</SplitView>
    </Page>;
  }
  const session = mode === 'upper_body' ? upper : keyboard;
  const otherRunning = (other === 'upper_body' ? upper : keyboard).controls.isRunning;
  return <Page title={modeName(mode)} icon={<ModeIcon mode={mode} size={17} />} sub={SUB[mode]} fixed
    actions={<>
      <button type="button" className="ui-btn" onClick={() => setHomeLayout('split')}><Columns2 size={15} />나란히 보기</button>
      <CameraButton mode={mode} collapse={false} />
    </>}
    pane={{ state: pane, size: 'monitor', label: '다른 측정 패널', title: otherRunning ? '함께 측정 중' : '다른 측정', children: <OtherMode mode={other} />,
      resize: drag }}>
    <FocusColumn mode={mode}>
      <ControlBar mode={mode} />
      <MonitoringPreview modeId={mode} fitHeight><Guidance mode={mode} /></MonitoringPreview>
      <div className="home-scores @container"><ModeMetrics mode={mode} /></div>
      <div className="home-trend"><LiveScoreChart points={session.trend} keyboard={mode === 'keyboard'} /></div>
    </FocusColumn>
  </Page>;
};

export default Dashboard;
