import type { AuthUser } from '../hooks/useAuth';

interface HeaderProps {
  user: AuthUser | null;
  authEnabled: boolean;
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenPlans: () => void;
  onHome: () => void;
}

/** Brand bar with the Amberox emblem, wordmark and account actions. */
export function Header({
  user,
  authEnabled,
  authBusy,
  onSignIn,
  onSignOut,
  onOpenPlans,
  onHome,
}: HeaderProps) {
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
        <nav aria-label="Account" className="no-print flex items-center gap-2">
          {authEnabled ? (
            user ? (
              <>
                <button type="button" className="btn-ghost min-h-10 px-3" onClick={onOpenPlans}>
                  My plans
                </button>
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={`Signed in as ${user.name}`}
                    width={32}
                    height={32}
                    referrerPolicy="no-referrer"
                    className="hidden h-8 w-8 rounded-full border border-stone-700 sm:block"
                  />
                ) : null}
                <button type="button" className="btn-ghost min-h-10 px-3" onClick={onSignOut}>
                  Sign out
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn-ghost min-h-10 px-3"
                onClick={onSignIn}
                disabled={authBusy}
              >
                <GoogleMark />
                {authBusy ? 'Signing in…' : 'Sign in to save'}
              </button>
            )
          ) : (
            <span
              className="hidden rounded-full border border-stone-800 px-3 py-1.5 text-xs text-stone-400 sm:inline"
              title="Saving not configured"
            >
              No sign-in needed
            </span>
          )}
        </nav>
      </div>
    </header>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.3 12 2.3 6.6 2.3 2.3 6.6 2.3 12s4.3 9.7 9.7 9.7c5.6 0 9.3-3.9 9.3-9.5 0-.6-.1-1.1-.2-1.6H12z"
      />
    </svg>
  );
}
