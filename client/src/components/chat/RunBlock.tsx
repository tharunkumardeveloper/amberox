import { AgentAvatar, AgentMessages } from '../AgentMessages';
import type { PlanRunState } from '../../hooks/usePlanRun';

/** The trio's messages for the current run, or a one-line summary of an earlier run. */
export function RunBlock({
  summary,
  run,
  runId,
}: {
  summary?: string;
  run: PlanRunState;
  runId: number;
}) {
  const current = run.runId === runId && !summary;
  if (!current) {
    return (
      <li className="flex items-center gap-3 text-xs text-stone-400">
        <span className="h-px flex-1 bg-stone-800" aria-hidden="true" />
        {summary ?? 'Earlier run'}
        <span className="h-px flex-1 bg-stone-800" aria-hidden="true" />
      </li>
    );
  }
  if (run.events.length === 0 && run.status !== 'running') return null;
  return (
    <>
      <li className="flex items-center gap-3 text-xs text-stone-400">
        <span className="h-px flex-1 bg-stone-800" aria-hidden="true" />
        <span className="flex items-center gap-1.5">
          <AgentAvatar agent="system" size="h-5 w-5" />
          {run.recorded ? 'Recorded real run · 0 AI calls' : 'The trio is on it'}
        </span>
        <span className="h-px flex-1 bg-stone-800" aria-hidden="true" />
      </li>
      <AgentMessages events={run.events} running={run.status === 'running'} />
    </>
  );
}
