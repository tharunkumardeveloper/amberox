import type { ReactNode } from 'react';
import type { MobileView } from '../MobileChrome';

interface MobileShellProps {
  view: MobileView;
  trio: ReactNode;
  chat: ReactNode;
  live: ReactNode;
  plan: ReactNode;
  sheet: ReactNode;
}

/** Mobile: the trio bar on top of every view, then Chat, Live or Plan. */
export function MobileShell({ view, trio, chat, live, plan, sheet }: MobileShellProps) {
  return (
    <main id="main" tabIndex={-1} className="app-shell flex min-h-0 flex-1 flex-col">
      <h1 className="sr-only">
        Amberox: AI event planner where an agent trio plans, checks and fixes your event
      </h1>
      <div className="no-print px-3 pt-2">{trio}</div>
      {view === 'chat' ? (
        chat
      ) : (
        <div
          key={view}
          className="motion-stage-in thin-scroll print-expand flex min-h-0 flex-1 flex-col overflow-y-auto p-3"
        >
          {view === 'live' ? live : plan}
        </div>
      )}
      {sheet}
    </main>
  );
}
