import { Columns2, Square } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import Page from '../components/layout/Page';
import { usePane } from '../components/layout/pane';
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
 * The bar at the bottom of 하나씩 보기, where Slack has its message box: state and time (the header names the mode), then
 * the controls. When the window is narrow the buttons move to a second line instead of cutting the state short.
 */
function ControlBar({ mode }: { mode: MonitoringMode }) {
  const end = useEndMeasurement();
  return <div className="home-composer @container/monitor">
    <div className="home-composer-state"><SessionStatus modeId={mode} /></div>
    <div className="home-composer-actions">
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
 * 학습(홈), Slack layout (2026-12-01). 하나씩 보기: the chosen mode large (camera, scores, the last 5 minutes) with its
 * controls in the bottom bar and the other mode in the right pane. 나란히 보기: both modes in two columns (시안 27).
 * Past scores are in 통계 and each day's records in 학습이력.
 */
const Dashboard = () => {
  const { upper, keyboard } = useMonitoring();
  const { search } = useLocation();
  const end = useEndMeasurement();
  const layout = useHomeLayout();
  const pane = usePane('home');
  if (layout === 'split') {
    return <Page title="나란히 보기" icon={<Columns2 size={17} />} sub="상체와 키보드를 같은 크기로" fixed
      actions={<button type="button" className="ui-btn" onClick={() => setHomeLayout('focus')}><Square size={14} />하나씩 보기</button>}>
      <h2 className="sr-only">학습</h2>
      <div className="home-split">
        <UpperCard className="dashboard-card" onStop={end} chart={<LiveScoreChart points={upper.trend} />} />
        <KeyboardCard className="dashboard-card" onStop={end} chart={<LiveScoreChart points={keyboard.trend} keyboard />} />
      </div>
    </Page>;
  }
  const mode = homeFocus(search, upper.controls.isRunning, keyboard.controls.isRunning);
  const other = otherMode(mode);
  const session = mode === 'upper_body' ? upper : keyboard;
  const otherRunning = (other === 'upper_body' ? upper : keyboard).controls.isRunning;
  return <Page title={modeName(mode)} icon={<ModeIcon mode={mode} size={17} />} sub={SUB[mode]} fixed
    actions={<>
      <button type="button" className="ui-btn" onClick={() => setHomeLayout('split')}><Columns2 size={15} />나란히 보기</button>
      <CameraButton mode={mode} collapse={false} />
    </>}
    pane={{ state: pane, label: '다른 측정 패널', title: otherRunning ? '함께 측정 중' : '다른 측정', children: <OtherMode mode={other} /> }}
    foot={<ControlBar mode={mode} />}>
    <section id={`dashboard-${mode}`} aria-label={`${modeName(mode)} 모니터링`} className="home-focus">
      <MonitoringPreview modeId={mode} fitHeight><Guidance mode={mode} /></MonitoringPreview>
      <div className="home-scores @container"><ModeMetrics mode={mode} /></div>
      <div className="home-trend"><LiveScoreChart points={session.trend} keyboard={mode === 'keyboard'} /></div>
    </section>
  </Page>;
};

export default Dashboard;
