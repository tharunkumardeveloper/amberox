/*
 * How might we make efficiency visible?
 * → A one-line receipt of what the run used: AI calls, tokens, models, time.
 */
import { formatDuration } from '../../lib/format';
import type { PlanResult } from '../../types';

const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

/** "6 AI calls · 11.2k tokens · 2 models · 14.6 s" (or the replay / rule-based equivalent). */
export function ReceiptLine({ plan, recorded }: { plan: PlanResult; recorded: boolean }) {
  const receipt = plan.receipt;
  let text: string;
  if (recorded)
    text = `Replay of a real run · 0 AI calls now · ${formatDuration(plan.durationMs)} originally`;
  else if (plan.source === 'rules')
    text = `Rule-based planner · 0 AI calls · ${formatDuration(plan.durationMs)}`;
  else if (!receipt) return null;
  else {
    const models = receipt.models.length;
    text = `${receipt.aiCalls} AI calls · ${compact(receipt.tokens)} tokens · ${models} model${models === 1 ? '' : 's'} · ${formatDuration(receipt.durationMs)}`;
  }
  return (
    <p
      className="rounded-lg border border-stone-800 px-3 py-1.5 text-[11px] text-stone-400"
      title={receipt?.models.join(', ')}
    >
      <span className="font-semibold text-stone-300">Run receipt</span> · {text}
    </p>
  );
}
