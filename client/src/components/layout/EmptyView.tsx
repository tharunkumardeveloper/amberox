interface EmptyViewProps {
  title: string;
  body: string;
  onBrief?: () => void;
  onRecorded?: () => void;
}

/** Mobile placeholder for the Live and Plan views before there is anything to show. */
export function EmptyView({ title, body, onBrief, onRecorded }: EmptyViewProps) {
  return (
    <div className="flex flex-1 flex-col justify-center gap-4 py-6">
      <div className="text-center">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-stone-400">{body}</p>
      </div>
      {onBrief ? (
        <button type="button" className="btn-primary min-h-11" onClick={onBrief}>
          Open the brief
        </button>
      ) : null}
      {onRecorded ? (
        <button type="button" className="btn-ghost min-h-11" onClick={onRecorded}>
          <span aria-hidden="true">▶</span> Watch a recorded run
        </button>
      ) : null}
    </div>
  );
}
