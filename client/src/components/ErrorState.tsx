/** Friendly error card with a retry that keeps the user's inputs. */
export function ErrorState({
  message,
  onRetry,
  onEdit,
}: {
  message: string;
  onRetry?: () => void;
  onEdit: () => void;
}) {
  return (
    <div role="alert" className="card mx-auto max-w-xl border-rose-400/40 p-6 text-center">
      <p className="text-3xl" aria-hidden="true">
        ⚠
      </p>
      <h2 className="mt-2 text-xl font-semibold">The agents hit a snag…</h2>
      <p className="mt-2 text-stone-300">{message}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        {onRetry ? (
          <button type="button" className="btn-primary" onClick={onRetry}>
            Try again
          </button>
        ) : null}
        <button type="button" className="btn-ghost" onClick={onEdit}>
          Edit the brief
        </button>
      </div>
    </div>
  );
}
