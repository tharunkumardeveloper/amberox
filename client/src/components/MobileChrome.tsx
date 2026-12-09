/*
 * How might the same app feel native on a phone?
 * → Full-height views switched by a bottom segmented nav (Chat · Live · Plan),
 *   the brief pinned above the composer, expanding into a bottom sheet.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { filledRequired, REQUIRED_FIELDS } from '../lib/brief';
import type { FormValues } from '../lib/example';

export type MobileView = 'chat' | 'live' | 'plan';

interface MobileNavProps {
  view: MobileView;
  onChange: (view: MobileView) => void;
  running: boolean;
  eventCount: number;
  planReady: boolean;
}

/** Bottom navigation for small screens (44px+ targets, safe-area aware). */
export function MobileNav({ view, onChange, running, eventCount, planReady }: MobileNavProps) {
  const items: { id: MobileView; label: string; icon: ReactNode; badge?: ReactNode }[] = [
    {
      id: 'chat',
      label: 'Chat',
      icon: <path d="M4 5h16v11H9l-5 4z" />,
    },
    {
      id: 'live',
      label: running ? 'Live' : 'Graph',
      icon: (
        <>
          <circle cx="6" cy="12" r="2.2" />
          <circle cx="18" cy="6" r="2.2" />
          <circle cx="18" cy="18" r="2.2" />
          <path d="M8 11l8-4M8 13l8 4" />
        </>
      ),
      badge: running ? (
        <span className="absolute -top-1 left-[calc(50%+0.4rem)] flex h-4 min-w-4 items-center justify-center rounded-full bg-sky-400 px-1 text-[10px] font-bold text-stone-950 tabular-nums">
          {eventCount}
        </span>
      ) : null,
    },
    {
      id: 'plan',
      label: 'Plan',
      icon: <path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5" />,
      badge:
        planReady && view !== 'plan' ? (
          <span className="absolute top-0 left-[calc(50%+0.5rem)] h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-stone-950" />
        ) : null,
    },
  ];
  return (
    <nav
      aria-label="Views"
      className="no-print shrink-0 border-t border-stone-800 bg-stone-950/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
    >
      <ul className="mx-auto grid max-w-md grid-cols-3 gap-1 p-1.5">
        {items.map((item) => {
          const active = item.id === view;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onChange(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition-colors ${active ? 'bg-amber-400/15 text-amber-300' : 'text-stone-400 hover:text-stone-200'}`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {item.icon}
                </svg>
                {item.label}
                {item.badge}
                {item.id === 'plan' && planReady ? <span className="sr-only">(ready)</span> : null}
                {item.id === 'live' && running ? <span className="sr-only">(running)</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

interface BriefBarProps {
  values: FormValues;
  valid: boolean;
  flashKey: number;
  onOpen: () => void;
  onStart: () => void;
  disabled: boolean;
}

/** Collapsed brief pinned above the mobile composer: "Brief · 3/4 ✓ · Edit". */
export function BriefBar({ values, valid, flashKey, onOpen, onStart, disabled }: BriefBarProps) {
  const done = filledRequired(values).length;
  return (
    <div className="relative flex items-center gap-2">
      {flashKey > 0 ? (
        <span
          key={flashKey}
          className="field-flash pointer-events-none absolute inset-0 rounded-xl"
          aria-hidden="true"
        />
      ) : null}
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-stone-700 bg-stone-900/80 px-3 text-left text-sm"
      >
        <span className="font-semibold text-stone-100">Brief</span>
        <span className="truncate text-stone-400">{values.eventType.trim() || 'not started'}</span>
        <span
          className={`ml-auto shrink-0 tabular-nums ${done === REQUIRED_FIELDS.length ? 'text-emerald-300' : 'text-stone-300'}`}
        >
          {done}/{REQUIRED_FIELDS.length}
          {done === REQUIRED_FIELDS.length ? ' ✓' : ''}
        </span>
        <span className="shrink-0 font-semibold text-amber-300">Edit</span>
      </button>
      {valid ? (
        <button
          type="button"
          className="btn-primary sheen min-h-11 shrink-0 px-3"
          onClick={onStart}
          disabled={disabled}
        >
          Plan it <span aria-hidden="true">→</span>
        </button>
      ) : null}
    </div>
  );
}

/** Bottom sheet on a native <dialog> (focus trap, Esc, focus return for free). */
export function BottomSheet({
  open,
  onClose,
  labelledBy,
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby={labelledBy}
      className="motion-stage-in mx-0 mt-auto mb-0 max-h-[90dvh] w-full max-w-none rounded-t-3xl border-t border-stone-700 bg-stone-900 p-0 text-stone-100 shadow-2xl backdrop:bg-black/70"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between bg-stone-900/95 px-4 pt-2 pb-1 backdrop-blur">
        <span className="mx-auto h-1.5 w-10 rounded-full bg-stone-700" aria-hidden="true" />
        <button
          type="button"
          onClick={onClose}
          className="absolute top-1 right-2 grid h-11 w-11 place-items-center rounded-full text-stone-300 hover:bg-stone-800"
          aria-label="Close brief"
        >
          ✕
        </button>
      </div>
      <div className="px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))]">{children}</div>
    </dialog>
  );
}
