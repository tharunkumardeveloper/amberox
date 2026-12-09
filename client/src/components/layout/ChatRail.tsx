/** The folded conversation on desktop: one button to bring it back. */
export function ChatRail({ onOpen, running }: { onOpen: () => void; running: boolean }) {
  return (
    <nav
      aria-label="Conversation"
      className="panel no-print flex w-14 shrink-0 flex-col items-center gap-3 py-3"
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label="Show the conversation"
        aria-expanded={false}
        className="btn-ghost grid h-10 w-10 place-items-center p-0"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path
            d="M4 5h16v11H8l-4 4z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      <button
        type="button"
        onClick={onOpen}
        tabIndex={-1}
        aria-hidden="true"
        className="rotate-180 text-xs tracking-wide text-stone-400 [writing-mode:vertical-rl] hover:text-amber-200"
      >
        {running ? 'Agents live' : 'Chat · ask for changes'}
      </button>
    </nav>
  );
}
