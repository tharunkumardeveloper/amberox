/** Friendly error card. Rate-limit failures lead with the free recorded run. */
export function ErrorState({
  message,
  rateLimited,
  onRetry,
  onEdit,
  onRecorded,
}: {
  message: string;
  rateLimited?: boolean;
  onRetry?: () => void;
  onEdit: () => void;
  onRecorded: () => void;
}) {
  return (
    <div role="alert" className="panel mx-auto w-full max-w-xl border-rose-400/40 p-6 text-center">
      <p className="text-3xl" aria-hidden="true">
        {rateLimited ? '⏳' : '⚠'}
      </p>
      <h2 className="mt-2 text-xl font-semibold">
        {rateLimited ? 'The AI is out of free quota for a moment' : 'The agents hit a snag…'}
      </h2>
      <p className="mt-2 text-stone-300">{message}</p>
      {rateLimited ? (
        <p className="mt-2 text-sm text-stone-400">
          While it cools down, watch a real run we recorded earlier — it uses no AI calls.
        </p>
      ) : null}
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        {rateLimited ? (
          <button type="button" className="btn-primary min-h-11" onClick={onRecorded}>
            <span aria-hidden="true">▶</span> Watch a recorded run
          </button>
        ) : null}
        {onRetry ? (
          <button
            type="button"
            className={`${rateLimited ? 'btn-ghost' : 'btn-primary'} min-h-11`}
            onClick={onRetry}
          >
            Try again
          </button>
        ) : null}
        <button type="button" className="btn-ghost min-h-11" onClick={onEdit}>
          Edit the brief
        </button>
      </div>
    </div>
  );
}
