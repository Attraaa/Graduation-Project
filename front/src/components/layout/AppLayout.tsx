import { Navigate, Outlet } from 'react-router-dom';
import { useEffect, useSyncExternalStore } from 'react';
import MonitoringProvider from '../../features/session/MonitoringProvider';
import MeasurementEndProvider from '../../features/session/MeasurementEnd';
import MonitoringDesktopBridge from '../../features/overlay/MonitoringDesktopBridge';
import SettingsWindowProvider from '../../features/settings/SettingsWindow';
import DiagnosticsReporter from '../../features/diagnostics/DiagnosticsReporter';
import RecordingStatus from '../../features/records/RecordingStatus';
import { discardUnsavedRecordings } from '../../features/records/recording';
import { currentSessionIdentity, isCurrentSession, readSession, subscribeSession } from '../../utils/apiClient';
import AppFrame from './AppFrame';

/**
 * The signed-in screens (Slack layout, 2026-12-01): the frame (`AppFrame`: the sidebar with both measurements and the
 * menus, the window strip and the current page with its header, body and right pane). Measurement, the completion popup
 * and 환경설정 live here, so they stay the same while pages change.
 */
const AppLayout = () => {
  const session = useSyncExternalStore(subscribeSession, currentSessionIdentity, currentSessionIdentity);
  useEffect(() => {
    let previous = readSession();
    return subscribeSession(() => {
      if (previous && !isCurrentSession(previous)) {
        discardUnsavedRecordings(previous.user.id);
        window.dispatchEvent(new Event('moti-stop-measurement'));
      }
      previous = readSession();
    });
  }, []);
  if (!session) return <Navigate to="/login" replace />;
  return (
    <MonitoringProvider key={session}>
      <MeasurementEndProvider>
        <SettingsWindowProvider>
          <DiagnosticsReporter />
          <MonitoringDesktopBridge />
          <AppFrame>
            <RecordingStatus errorsOnly />
            <Outlet />
          </AppFrame>
        </SettingsWindowProvider>
      </MeasurementEndProvider>
    </MonitoringProvider>
  );
};

export default AppLayout;
