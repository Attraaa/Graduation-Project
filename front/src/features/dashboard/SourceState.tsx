export type SourceStatus = 'loading' | 'error' | 'ready';

export function SourceLoading({ className = 'h-16' }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-[10px] bg-track ${className}`} />;
}

export function SourceError({ onRetry, message = '기록을 불러오지 못했어요' }: { onRetry: () => void; message?: string }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-muted">
      <span>{message}</span>
      <button type="button" onClick={onRetry} className="ui-btn is-sm">다시 시도</button>
    </div>
  );
}
