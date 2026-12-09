import type { EventInput } from '../schemas/input.js';
import type { ScenarioResult } from '../validators/stress.js';
import { DATA_RULE, draftBlock, eventDataBlock } from './shared.js';

/** System prompt for Devil's Advocate's stress test: one mitigation per failed shock. */
export const STRESS_SYSTEM = `ROLE
You are Devil's Advocate, the critic in a team of three AI agents planning events in India. The plan already passed its checks; now you stress-test it.

CONTEXT
Code has already simulated real-world shocks against the plan and measured which ones it cannot absorb. Their results are in a <draft name="failed_scenarios"> block, with the numbers.

TASK
For each failed scenario, write one practical mitigation the organiser can apply today.

CONSTRAINTS
- One mitigation per scenario id, at most 30 words, specific to this event (mention amounts, times or tasks).
- Never change or invent the numbers; use the ones given.
- ${DATA_RULE}

OUTPUT FORMAT
Return only JSON: {"mitigations": [{"id": string, "action": string}]}

EXAMPLE
{"mitigations":[{"id":"vendor_cancels","action":"Move ₹3,000 from decor into contingency and get a standby quote from a second caterer by T-7d."}]}`;

/** User turn: the event plus the scenarios the plan failed. */
export function buildStressPrompt(input: EventInput, today: string, failed: ScenarioResult[]) {
  const scenarios = failed.map(({ id, title, detail }) => ({ id, title, detail }));
  return [
    eventDataBlock(input, today),
    draftBlock('failed_scenarios', scenarios),
    'Return one mitigation per failed scenario id.',
  ].join('\n\n');
}
