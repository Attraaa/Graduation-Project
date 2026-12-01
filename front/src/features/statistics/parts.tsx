/** A bordered block on a statistics or review page (styles/ui.css). */
export const CARD = 'ui-block';

export interface LegendItem { key: string; name: string; color: string; dashed?: boolean }

export function CardTitle({ title }: { title: string }) {
  return <h3 className="mb-2 text-sm font-extrabold text-heading">{title}</h3>;
}

export function ChartHeader({ title, legend }: { title: string; legend: LegendItem[] }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-extrabold text-heading">{title}</h3>
      <ul className="flex flex-wrap items-center gap-3 text-xs text-muted">
        {legend.map(item => (
          <li key={item.key} className="flex items-center gap-1">
            <span aria-hidden="true" className={item.dashed ? 'h-0 w-3 border-t-2 border-dashed' : 'h-2 w-2 rounded-full'}
              style={item.dashed ? { borderColor: item.color } : { background: item.color }} />
            {item.name}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EmptyChart({ text = '이 기간에 측정한 기록이 없어요' }: { text?: string }) {
  return <p className="flex h-64 items-center justify-center px-4 text-center text-sm text-muted">{text}</p>;
}

export function Waiting() {
  return <p className="text-sm text-muted">기록이 쌓이면 보여요</p>;
}

export function HistoryLink({ onClick, text = '학습이력에서 보기 →' }: { onClick: () => void; text?: string }) {
  return <button type="button" onClick={onClick} className="ui-link mt-3 text-sm">{text}</button>;
}
