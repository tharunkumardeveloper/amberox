import recording from '../fixtures/example-run.json' with { type: 'json' };
import type { EventInput } from '../schemas/input.js';
import type { StreamEvent } from '../types.js';
import { finalizeResult } from '../agents/finalize.js';

/**
 * A real, unedited run of the "Try an example" brief (recorded from live
 * Gemini calls). Replaying it lets demos and judges see the full agent loop
 * instantly without spending any AI quota.
 */
export const EXAMPLE_EVENTS = (recording.events as unknown as StreamEvent[]).map((event) =>
  event.type === 'run_completed' ? { ...event, result: finalizeResult(event.result) } : event,
);

/** The brief that produced the recording (shown in the form when the example is chosen). */
export const EXAMPLE_INPUT: EventInput = (() => {
  const done = EXAMPLE_EVENTS.find((e) => e.type === 'run_completed');
  if (!done || done.type !== 'run_completed') throw new Error('Recorded run is incomplete');
  return done.result.input;
})();

/** Delay before each replayed event: the original gap, compressed and clamped. */
export function replayDelays(
  events: StreamEvent[],
  { speed = 0.5, minMs = 80, maxMs = 1400 } = {},
): number[] {
  return events.map((event, i) =>
    i === 0 ? 0 : Math.min(maxMs, Math.max(minMs, (event.t - events[i - 1].t) * speed)),
  );
}
