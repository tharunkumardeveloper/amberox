import { z } from 'zod';
import { callAgentJson } from '../lib/agentJson.js';
import type { LlmClient } from '../lib/llm.js';
import { buildStressPrompt, STRESS_SYSTEM } from '../prompts/stressTest.js';
import {
  stressTest,
  TEMPLATE_MITIGATIONS,
  type StressPlan,
  type StressReport,
} from '../validators/stress.js';

const mitigationSchema = z.object({
  mitigations: z
    .array(z.object({ id: z.string().max(40), action: z.string().min(1).max(300) }))
    .max(6),
});

interface StressContext {
  llm: LlmClient;
  today: string;
  signal?: AbortSignal;
}

/**
 * Runs the code stress test, then (only if something failed) makes ONE AI call
 * for event-specific mitigations. If the AI is unavailable the report still
 * comes back, with template mitigations and mitigationSource "rules".
 */
export async function runStressTest(plan: StressPlan, ctx: StressContext): Promise<StressReport> {
  const report = stressTest(plan);
  const failed = report.scenarios.filter((s) => !s.passed);
  if (failed.length === 0) return report;

  let aiActions = new Map<string, string>();
  try {
    const out = await callAgentJson({
      agent: "Devil's Advocate",
      llm: ctx.llm,
      system: STRESS_SYSTEM,
      prompt: buildStressPrompt(plan.input, ctx.today, failed),
      schema: mitigationSchema,
      temperature: 0.3,
      tier: 'fast',
      signal: ctx.signal,
    });
    aiActions = new Map(out.mitigations.map((m) => [m.id, m.action]));
  } catch (error) {
    console.error('[stress] AI mitigations unavailable:', (error as Error).message);
  }

  const usedAi = failed.every((s) => aiActions.has(s.id));
  for (const scenario of failed) {
    scenario.mitigation = aiActions.get(scenario.id) ?? TEMPLATE_MITIGATIONS[scenario.id];
  }
  return { ...report, mitigationSource: usedAi ? 'ai' : 'rules' };
}
