import { useSyncExternalStore } from 'react';
import { recordingMessage, subscribeRecording, retryRecordings } from './recording';

/** A saving failure stays above every page until the records are saved (errorsOnly), with a retry button. */
export default function RecordingStatus({ errorsOnly = false }: { errorsOnly?: boolean }) {
  const message = useSyncExternalStore(subscribeRecording, recordingMessage, recordingMessage);
  const failed = message.startsWith('저장 실패');
  if (errorsOnly && !failed) return null;
  return <div className="app-banner">
    <div data-recording-status aria-live="polite" className={`flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm ${failed
      ? 'border-danger/40 bg-mode-eye-soft text-heading' : 'border-border bg-surface-muted text-muted'}`}>
      <p className="min-w-0 flex-1">{message}</p>
      {failed && <button type="button" className="ui-btn is-sm" onClick={() => { void retryRecordings().catch(() => {}); }}>저장 재시도</button>}
    </div>
  </div>;
}
