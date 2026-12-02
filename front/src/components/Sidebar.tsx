import { useState, useSyncExternalStore } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BarChart2, CalendarDays, LogOut, PanelLeftClose, Pause, Play, Settings, Sparkles, Square } from 'lucide-react';
import motiIconUrl from '../assets/moti-icon.svg';
import { useMonitoring } from '../features/session/monitoringContext';
import { useEndMeasurement } from '../features/session/measurementEndContext';
import { modeName, type MonitoringMode } from '../features/session/modes';
import { sessionClock, sessionLabel } from '../features/session/presentation';
import { homeFocus, homePath, setHomeLayout, useHomeLayout } from '../features/dashboard/homeView';
import { recordingDeletionPending, subscribeRecordingDeletion } from '../features/records/deletion';
import { useOpenSettings } from '../features/settings/settingsWindowContext';
import OverlayButton from '../features/overlay/OverlayButton';
import { getCurrentUser, logoutAfterSaving } from '../utils/authStore';
import { subscribeSession } from '../utils/apiClient';
import { useDialog } from './dialog/useDialog';

const RECORDS = [
  { name: '학습이력', path: '/history', icon: <CalendarDays size={18} /> },
  { name: '통계', path: '/statistics', icon: <BarChart2 size={18} /> },
  { name: 'AI 총평', path: '/ai-review', icon: <Sparkles size={18} /> },
];

/**
 * One measurement in the sidebar (Slack layout, 2026-12-01): its state and time stay in view on every screen, with
 * start, pause or resume, and stop. The name opens it large on the home screen; start also goes there, because the
 * upper body's 5-second reference is guided inside the home camera view.
 */
function ModeItem({ mode }: { mode: MonitoringMode }) {
  const all = useMonitoring();
  const session = mode === 'upper_body' ? all.upper : all.keyboard;
  const { controls } = session;
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const layout = useHomeLayout();
  const end = useEndMeasurement();
  const deleting = useSyncExternalStore(subscribeRecordingDeletion, recordingDeletionPending, recordingDeletionPending);
  const name = modeName(mode);
  const onHome = pathname === '/dashboard';
  const large = onHome && layout === 'focus' && homeFocus(search, all.upper.controls.isRunning, all.keyboard.controls.isRunning) === mode;
  const state = sessionLabel(controls, session.snapshot.phase);
  const open = () => { setHomeLayout('focus'); navigate(homePath(mode)); };
  const pauseLabel = controls.isPaused ? '재개' : '일시정지';
  return <div className={`sb-mode${mode === 'keyboard' ? ' is-keyboard' : ''}`} data-current={large || (onHome && layout === 'split')}>
    <span aria-hidden="true" className="sb-dot" data-on={controls.isRunning && !controls.isPaused} data-paused={controls.isRunning && controls.isPaused} />
    <button type="button" className="sb-mode-name" onClick={open} aria-current={large ? 'page' : undefined} title={`${name} 크게 보기`}>
      <b>{name}</b><small><span>{state}</span>{controls.isRunning && <span>{`\u00a0· ${sessionClock(controls.elapsedSeconds)}`}</span>}</small>
    </button>
    <span role="group" aria-label={`${name} 측정 제어`} className="sb-mode-ctl">
      {controls.isRunning ? <>
        <button type="button" className={`sb-ctl${controls.isPaused ? ' is-go' : ''}`} aria-label={`${name} ${pauseLabel}`} title={pauseLabel}
          onClick={controls.isPaused ? controls.resume : controls.pause}>
          {controls.isPaused ? <Play size={13} fill="currentColor" /> : <Pause size={13} fill="currentColor" />}
        </button>
        <button type="button" className="sb-ctl is-stop" aria-label={`${name} 중지`} title="중지" onClick={() => end(mode)}><Square size={11} fill="currentColor" /></button>
      </> : <button type="button" className="sb-ctl is-go" data-session-start={mode} disabled={deleting} aria-label={`${name} 시작`}
        title={deleting ? '기록을 삭제한 뒤 측정을 시작할 수 있어요' : '시작'} onClick={() => { session.start(); open(); }}>
        <Play size={13} fill="currentColor" />
      </button>}
    </span>
  </div>;
}

/** `onHide` slides the sidebar out (AppFrame); its button sits in the top row, at the height of the window strip. */
const Sidebar = ({ onHide }: { onHide?: () => void }) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { confirm, notify } = useDialog();
  const { upper, keyboard } = useMonitoring();
  const openSettings = useOpenSettings();
  const nickname = useSyncExternalStore(subscribeSession, () => getCurrentUser()?.nickname || getCurrentUser()?.username || '');
  const [leaving, setLeaving] = useState(false);
  const measuring = upper.controls.isRunning || keyboard.controls.isRunning;
  const running = [upper.controls.isRunning && '상체', keyboard.controls.isRunning && '키보드'].filter(Boolean);

  const handleLogout = async () => {
    if (leaving) return;
    const confirmed = await confirm({
      title: '로그아웃',
      message: measuring ? '측정 중이에요. 측정을 멈추고 지금까지의 기록을 저장한 뒤 로그아웃할까요?' : '현재 계정에서 로그아웃하시겠습니까?',
      tone: 'danger',
      confirmLabel: '로그아웃',
      cancelLabel: '취소',
    });
    if (!confirmed) return;
    // The last batches are sent with the current login, so the session is cleared only after they are saved.
    setLeaving(true);
    try {
      const left = await logoutAfterSaving(() => confirm({
        title: '기록 저장 실패',
        message: '마지막 측정 기록을 서버에 저장하지 못했어요. 로그아웃하면 저장하지 못한 기록은 사라져요. 그래도 로그아웃할까요?',
        tone: 'danger',
        confirmLabel: '그래도 로그아웃',
        cancelLabel: '취소',
      }));
      if (left) navigate('/login');
    } catch {
      await notify({ title: '로그아웃 실패', message: '이 기기에서 로그인 정보를 지우지 못했어요. 저장 설정을 확인한 뒤 다시 시도해 주세요.', tone: 'warning' });
    } finally { setLeaving(false); }
  };

  return (
    <nav id="app-sidebar" aria-label="주 메뉴" className="app-sidebar" data-focus-region>
      <div className="sb-workspace">
        <img src={motiIconUrl} alt="" draggable={false} /><b>Moti</b>
        {onHide && <button id="sidebar-hide" type="button" className="sb-toggle" aria-expanded="true" aria-label="사이드바 닫기" title="사이드바 닫기"
          onClick={onHide}><PanelLeftClose size={17} /></button>}
      </div>
      <div className="sb-me">
        <span aria-hidden="true" className="sb-avatar" data-live={measuring}>{(nickname || '?').charAt(0).toUpperCase()}</span>
        <div className="sb-me-text"><b>{nickname || '사용자'}</b><small>{running.length ? `측정 중 · ${running.join('·')}` : '측정 없음'}</small></div>
      </div>
      <section className="sb-section" aria-labelledby="sb-measure"><h2 id="sb-measure">측정</h2>
        <ModeItem mode="upper_body" /><ModeItem mode="keyboard" />
      </section>
      <section className="sb-section" aria-labelledby="sb-records"><h2 id="sb-records">기록</h2>
        {RECORDS.map(item => <Link key={item.path} to={item.path} className="sb-item" aria-current={pathname === item.path ? 'page' : undefined}>
          {item.icon}<span>{item.name}</span>
        </Link>)}
      </section>
      <section className="sb-section" aria-labelledby="sb-tools"><h2 id="sb-tools">도구</h2>
        <OverlayButton />
        <button type="button" className="sb-item" onClick={() => openSettings()}><Settings size={18} /><span>환경설정</span></button>
      </section>
      <div className="sb-foot">
        <button type="button" className="sb-item is-out" disabled={leaving} onClick={() => { void handleLogout(); }}>
          <LogOut size={18} /><span>{leaving ? '기록 저장 중…' : '로그아웃'}</span>
        </button>
      </div>
    </nav>
  );
};

export default Sidebar;
