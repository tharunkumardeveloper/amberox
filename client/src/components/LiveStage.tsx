/*
 * How might we visualise the plan growing over time from the agents' tasks?
 * → Mission control: the trio's status on top, the live dependency graph
 *   filling the stage, and a replay scrubber underneath.
 */
import { AgentTrio } from './AgentTrio';
import { ErrorState } from './ErrorState';
import { GraphStage } from './GraphStage';
import type { PlanRunState } from '../hooks/usePlanRun';

/** Honest label for replays of a real recorded run, with a way to run live. */
export function RecordedBanner({
  onRunLive,
  disabled,
}: {
  onRunLive: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-sky-400/30 bg-sky-400/10 px-3 py-2 text-sm text-sky-100">
      <span aria-hidden="true">▶</span>
      <strong className="font-semibold">Recorded real run</strong>
      <span className="text-sky-200/80">· 0 AI calls</span>
      <button
        type="button"
        onClick={onRunLive}
        disabled={disabled}
        className="ml-auto min-h-9 rounded-lg px-2 font-semibold text-amber-300 underline decoration-amber-300/50 underline-offset-4 hover:text-amber-200 disabled:opacity-50"
      >
        Run it live instead
      </button>
    </div>
  );
}

interface LiveStageProps {
  run: PlanRunState;
  onRunLive: () => void;
  onRecorded: () => void;
  onRetry?: () => void;
  onEdit: () => void;
}

/** The running (or failed) phase: agent status, live graph and replay. */
export function LiveStage({ run, onRunLive, onRecorded, onRetry, onEdit }: LiveStageProps) {
  const running = run.status === 'running';
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {run.recorded ? <RecordedBanner onRunLive={onRunLive} disabled={running} /> : null}
      <AgentTrio events={run.events} running={running} />
      {run.status === 'error' ? (
        <ErrorState
          message={run.error ?? 'Something went wrong.'}
          rateLimited={run.rateLimited}
          onRetry={onRetry}
          onEdit={onEdit}
          onRecorded={onRecorded}
        />
      ) : null}
      {run.events.length > 0 || running ? (
        <GraphStage events={run.events} running={running} />
      ) : null}
    </div>
  );
}
