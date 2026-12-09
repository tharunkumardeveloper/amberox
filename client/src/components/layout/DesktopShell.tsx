import type { ReactNode } from 'react';
import { ChatRail } from './ChatRail';

export type Phase = 'idle' | 'running' | 'error' | 'done';

interface DesktopShellProps {
  phase: Phase;
  chatCollapsed: boolean;
  onShowChat: () => void;
  conversation: ReactNode;
  trio: ReactNode;
  stage: ReactNode;
}

/**
 * Desktop: conversation on the left (folds to a rail once the plan is ready),
 * the stage on the right with the agent trio pinned at the top.
 */
export function DesktopShell({
  phase,
  chatCollapsed,
  onShowChat,
  conversation,
  trio,
  stage,
}: DesktopShellProps) {
  return (
    <main id="main" tabIndex={-1} className="app-shell flex min-h-0 flex-1 gap-4 p-4">
      <h1 className="sr-only">
        Amberox: AI event planner where an agent trio plans, checks and fixes your event
      </h1>
      {chatCollapsed ? (
        <ChatRail onOpen={onShowChat} running={phase === 'running'} />
      ) : (
        <div className="no-print flex w-[36%] max-w-[30rem] min-w-[21rem] shrink-0">
          {conversation}
        </div>
      )}
      <section
        aria-label="Stage"
        className="panel print-expand flex min-h-0 min-w-0 flex-1 flex-col overflow-clip"
      >
        <div className="no-print px-4 pt-3">{trio}</div>
        <div
          key={phase}
          className={`motion-stage-in print-expand flex min-h-0 flex-1 flex-col p-4 pt-3 ${phase === 'idle' ? 'thin-scroll overflow-y-auto' : 'overflow-clip'}`}
        >
          {stage}
        </div>
      </section>
    </main>
  );
}
