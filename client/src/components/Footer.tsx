/** Site footer with credits and data-handling note. */
export function Footer({ model }: { model?: string }) {
  return (
    <footer className="no-print mt-20 border-t border-stone-800/80">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-8 text-sm text-stone-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          <span className="font-semibold text-stone-300">Amberox</span> · three AI agents that plan,
          build and argue until your event plan is safe to use.
        </p>
        <p>
          Powered by Google Gemini{model ? ` (${model})` : ''} · Your inputs are only used to make
          your plan.
        </p>
      </div>
    </footer>
  );
}
