interface HeaderProps {
  onOpenPlans: () => void;
  onHome: () => void;
}

/** Brand bar with the Amberox emblem, wordmark and the on-device "My plans" list. */
export function Header({ onOpenPlans, onHome }: HeaderProps) {
  return (
    <header className="relative z-30 h-14 shrink-0 border-b border-stone-800/80 bg-stone-950/70 backdrop-blur-md">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-amber-400 focus:px-3 focus:py-2 focus:text-stone-950"
      >
        Skip to content
      </a>
      <div className="flex h-full items-center justify-between gap-3 px-4">
        <button
          type="button"
          onClick={onHome}
          className="flex items-center gap-2.5 rounded-lg"
          aria-label="Amberox home"
        >
          <img
            src="/emblem-192.webp"
            alt="Amberox logo"
            width={32}
            height={32}
            className="h-8 w-8"
          />
          <span className="text-base font-semibold tracking-[0.28em] text-stone-100 sm:text-lg">
            AMBERO<span className="text-amber-400">X</span>
          </span>
        </button>
        <nav aria-label="Saved plans" className="no-print flex items-center gap-2">
          <button type="button" className="btn-ghost min-h-10 px-3" onClick={onOpenPlans}>
            My plans
          </button>
        </nav>
      </div>
    </header>
  );
}
