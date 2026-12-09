/* global console, URL */
/**
 * Single AI vs agent trio benchmark (real model calls, no mocks).
 *
 * For each brief: (A) one AI call writes the whole plan, (B) the full trio runs.
 * Both are graded by the SAME deterministic code checks and readiness score.
 *
 * Usage (keys come from server/.env, never from this file):
 *   npm run build && node --env-file=.env scripts/benchmark.mjs
 * Writes docs/benchmark.json and prints a markdown table.
 */
import { writeFileSync } from 'node:fs';
import { z } from 'zod';
import { loadConfig } from '../dist/config.js';
import { createLlmClient } from '../dist/lib/providers.js';
import { runPlanner } from '../dist/agents/orchestrator.js';
import { runAllChecks } from '../dist/validators/index.js';
import { computeReadiness } from '../dist/validators/readiness.js';
import { parseAgentJson, toResponseSchema } from '../dist/lib/agentJson.js';
import { budgetItemSchema, checklistItemSchema, scheduleItemSchema } from '../dist/schemas/plan.js';

const TODAY = new Date().toISOString().slice(0, 10);
const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

const BRIEFS = [
  {
    eventType: 'College tech fest',
    date: inDays(30),
    budget: 50000,
    guests: 200,
    city: 'Chennai',
    startTime: '09:00',
    endTime: '18:00',
    notes: 'Hackathon, 3 workshops, prize ceremony',
  },
  {
    eventType: 'Birthday party',
    date: inDays(10),
    budget: 15000,
    guests: 30,
    city: 'Bengaluru',
    startTime: '17:00',
    endTime: '21:00',
    notes: 'Kids, cake, magician',
  },
  {
    eventType: 'Corporate offsite',
    date: inDays(45),
    budget: 300000,
    guests: 80,
    city: 'Goa',
    startTime: '09:30',
    endTime: '17:30',
    notes: 'Outdoor team games on the beach lawn',
  },
  {
    eventType: 'Wedding reception',
    date: inDays(60),
    budget: 800000,
    guests: 400,
    city: 'Hyderabad',
    startTime: '18:00',
    endTime: '23:00',
    notes: 'Open-air garden venue, live band',
  },
  {
    eventType: 'Community workshop',
    date: inDays(2),
    budget: 8000,
    guests: 40,
    city: 'Pune',
    startTime: '10:00',
    endTime: '13:00',
    notes: 'Free entry, tea and snacks',
  },
  {
    eventType: 'Product launch',
    date: inDays(21),
    budget: 150000,
    guests: 120,
    city: 'Mumbai',
    startTime: '16:00',
    endTime: '20:00',
    notes: 'Press, demo stations, cocktail hour',
  },
];

/** The fair baseline: one capable prompt for the whole plan, same model, same output types. */
const singleSchema = z.object({
  schedule: z.array(scheduleItemSchema).min(1).max(30),
  budget: z.array(budgetItemSchema).min(1).max(30),
  checklist: z.array(checklistItemSchema).min(1).max(40),
});
const SINGLE_SYSTEM =
  'You are an expert event planner. Produce a complete, realistic plan as JSON: a schedule inside the event hours with no overlaps, a budget in INR that never exceeds the total and keeps a contingency reserve, and a checklist with due dates (days before the event) covering venue, food, permissions, safety and communication. ' +
  'Format: times are 24-hour "HH:MM"; budget amounts are whole rupees; each checklist "due" is "T-<days>d" (days before the event, never before today, "T-0d" = event day); priority is high, medium or low.';
const STEPS = [
  {
    id: 'schedule',
    title: 'Schedule',
    description: 'Draft the schedule',
    dependsOn: [],
    assignedTo: 'workhorse',
    output: 'schedule',
  },
  {
    id: 'budget',
    title: 'Budget',
    description: 'Allocate the budget',
    dependsOn: ['schedule'],
    assignedTo: 'workhorse',
    output: 'budget',
  },
  {
    id: 'checklist',
    title: 'Checklist',
    description: 'Prepare the checklist',
    dependsOn: ['schedule', 'budget'],
    assignedTo: 'workhorse',
    output: 'checklist',
  },
];

function grade(draft, steps, input, extra = {}) {
  const checks = runAllChecks(draft, steps, input, TODAY);
  const readiness = computeReadiness(
    { checks, audit: extra.audit ?? [], risks: extra.risks ?? [], input },
    TODAY,
  );
  return {
    passed: checks.filter((c) => c.passed).length,
    verified: checks.every((c) => c.passed),
    errors: checks.flatMap((c) => c.issues).filter((i) => i.severity === 'error').length,
    failed: checks.filter((c) => !c.passed).map((c) => c.check),
    readiness: readiness.score,
  };
}

async function single(llm, input) {
  const started = Date.now();
  let tokens = 0;
  const base = `Plan this event. Today is ${TODAY}.\n<brief>\n${JSON.stringify(input)}\n</brief>`;
  let prompt = base;
  // Same retry policy as the trio: one retry with the exact validation error.
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await llm.generateJson({
      system: SINGLE_SYSTEM,
      prompt,
      jsonSchema: toResponseSchema(singleSchema),
      onUsage: (u) => (tokens += u.tokens),
    });
    const parsed = parseAgentJson(text, singleSchema);
    if (parsed.ok)
      return {
        ...grade(parsed.data, STEPS, input),
        calls: attempt + 1,
        tokens,
        ms: Date.now() - started,
      };
    prompt = `${base}\nYour previous answer was invalid: ${parsed.error}. Return corrected JSON.`;
  }
  return {
    passed: 0,
    verified: false,
    errors: 1,
    failed: ['invalid JSON'],
    readiness: 0,
    calls: 2,
    tokens,
    ms: Date.now() - started,
  };
}

async function trio(llm, input) {
  const started = Date.now();
  const plan = await runPlanner({ llm, input, today: TODAY, emit: () => {} });
  const g = grade(plan, plan.steps, input, { audit: plan.audit, risks: plan.risks });
  return {
    ...g,
    readiness: plan.readiness?.score ?? g.readiness,
    calls: plan.receipt?.aiCalls ?? 0,
    tokens: plan.receipt?.tokens ?? 0,
    ms: Date.now() - started,
    caught: plan.audit.length,
    rounds: plan.rounds,
  };
}

const config = loadConfig();
const llm = createLlmClient(
  { geminiApiKey: config.geminiApiKey, groqApiKey: config.groqApiKey },
  config.models,
);
const rows = [];
for (const input of BRIEFS) {
  const a = await single(llm, input).catch((e) => ({ error: String(e.message ?? e) }));
  const b = await trio(llm, input).catch((e) => ({ error: String(e.message ?? e) }));
  rows.push({
    event: input.eventType,
    guests: input.guests,
    budget: input.budget,
    single: a,
    trio: b,
  });
  console.error(`${input.eventType}: single ${a.passed ?? 'x'}/5 · trio ${b.passed ?? 'x'}/5`);
}
writeFileSync(
  new URL('../../docs/benchmark.json', import.meta.url),
  JSON.stringify({ date: TODAY, model: llm.model, rows }, null, 2),
);

const cell = (r) => (r.error ? `error` : `${r.passed}/5${r.verified ? ' ✓' : ''} · ${r.readiness}`);
console.log('| Event | Single AI (checks · readiness) | Trio (checks · readiness) | Trio fixes |');
console.log('|---|---|---|---|');
for (const r of rows)
  console.log(
    `| ${r.event} | ${cell(r.single)}${r.single.failed?.length ? ` (failed: ${r.single.failed.join(', ')})` : ''} | ${cell(r.trio)} | ${r.trio.caught ?? '-'} caught · ${r.trio.rounds ?? '-'} rounds |`,
  );
