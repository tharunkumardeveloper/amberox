import { callAgentJson } from '../lib/agentJson.js';
import type { LlmClient } from '../lib/llm.js';
import { buildMastermindPrompt, MASTERMIND_SYSTEM } from '../prompts/mastermind.js';
import type { EventInput } from '../schemas/input.js';
import { mastermindOutputSchema, SECTIONS, type MastermindOutput } from '../schemas/plan.js';
import { validateGraph } from '../validators/graph.js';

/**
 * Mastermind's output schema plus graph rules: the dependency graph must be
 * acyclic with valid references, and every deliverable must have a step. A
 * violation triggers the standard one-time retry with the exact problem.
 */
export const mastermindPlanSchema = mastermindOutputSchema.superRefine((plan, ctx) => {
  for (const problem of validateGraph(plan.steps).issues) {
    ctx.addIssue({ code: 'custom', message: problem.message, path: ['steps'] });
  }
  for (const section of SECTIONS) {
    if (!plan.steps.some((s) => s.output === section)) {
      ctx.addIssue({
        code: 'custom',
        message: `No step produces the ${section}.`,
        path: ['steps'],
      });
    }
  }
});

/** Asks Mastermind to break the event into a validated dependency graph of steps. */
export function planSteps(
  llm: LlmClient,
  input: EventInput,
  { today, signal }: { today: string; signal?: AbortSignal },
): Promise<MastermindOutput> {
  return callAgentJson({
    agent: 'Mastermind',
    llm,
    system: MASTERMIND_SYSTEM,
    prompt: buildMastermindPrompt(input, today),
    schema: mastermindPlanSchema,
    temperature: 0.3,
    tier: 'reasoning',
    signal,
  });
}
