import { inr } from '../lib/format.js';
import { finalizeResult } from './finalize.js';
import { fitBudget } from './fitBudget.js';
import { daysBetween, toMinutes, todayIso } from '../lib/time.js';
import type { EventInput } from '../schemas/input.js';
import type { BudgetItem, ChecklistItem, ScheduleItem } from '../schemas/plan.js';
import type { PlanDraft, PlanResult } from '../types.js';
import { isOutdoor, runAllChecks } from '../validators/index.js';
import {
  CONTINGENCY_SHARE,
  DEFAULTS,
  KIND_RE,
  SHARES,
  SLOTS,
  STEPS,
  TASKS,
  type Kind,
  type TaskContext,
} from './ruleData.js';
import { PER_GUEST_LIMITS } from '../validators/perGuest.js';

/**
 * Rule-based planner: a deterministic, zero-AI fallback used when every model
 * is unavailable (e.g. all free-tier quotas exhausted). It builds a plan from
 * templates per event kind and is checked by the SAME five validators, so the
 * "Verified" badge means exactly what it means for an AI plan. The UI labels
 * these plans clearly ("rule-based planner").
 */

export function eventKind(eventType: string): Kind {
  return KIND_RE.find(([, re]) => re.test(eventType))?.[0] ?? 'general';
}

const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

export function ruleSchedule(input: EventInput, kind: Kind): ScheduleItem[] {
  const d = DEFAULTS[kind];
  const start = toMinutes(input.startTime ?? d.start);
  const end = input.endTime
    ? toMinutes(input.endTime)
    : Math.min(start + d.hours * 60, toMinutes('23:59'));
  const span = end - start;
  const slots = SLOTS[kind];
  if (span < slots.length * 15) {
    return [
      { time_start: hhmm(start), time_end: hhmm(end), activity: 'Main event', owner: 'Host' },
    ];
  }
  const items: ScheduleItem[] = [];
  let cursor = start;
  slots.forEach(([activity, owner, share], i) => {
    const last = i === slots.length - 1;
    const next = last ? end : cursor + Math.max(15, Math.round((span * share) / 5) * 5);
    items.push({ time_start: hhmm(cursor), time_end: hhmm(Math.min(next, end)), activity, owner });
    cursor = Math.min(next, end);
  });
  return items.filter((s) => toMinutes(s.time_end) > toMinutes(s.time_start));
}

const round100 = (n: number) => Math.max(0, Math.floor(n / 100) * 100);
type Line = { category: string; amount: number; type: 'food' | 'venue' | 'other' };

/** Food is enough to feed everyone when the budget allows, never implausibly much; venue is capped. */
function cappedAmount(input: EventInput, share: number, type: Line['type']): number {
  const { budget, guests } = input;
  const amount = budget * share;
  if (type === 'venue') return Math.min(amount, PER_GUEST_LIMITS.venueMax * 0.9 * guests);
  if (type !== 'food') return amount;
  const floor = Math.min(PER_GUEST_LIMITS.foodMin * 1.25 * guests, budget * 0.8);
  return Math.min(Math.max(amount, floor), PER_GUEST_LIMITS.foodMax * 0.9 * guests);
}

/** Rescales the "other" lines into what food and venue left, keeping a 10% reserve. */
function rescaleOthers(lines: Line[], kind: Kind, budget: number) {
  const shares = SHARES[kind];
  const fixed = lines.filter((l) => l.type !== 'other').reduce((s, l) => s + l.amount, 0);
  const otherShare = shares.filter(([, , t]) => t === 'other').reduce((s, [, x]) => s + x, 0);
  const room = Math.max(0, budget * (1 - CONTINGENCY_SHARE) - fixed);
  for (const line of lines.filter((l) => l.type === 'other')) {
    const share = shares.find(([c]) => c === line.category)?.[1] ?? 0;
    line.amount = round100(otherShare > 0 ? (room * share) / otherShare : 0);
  }
}

export function ruleBudget(input: EventInput, kind: Kind): BudgetItem[] {
  const { budget, guests } = input;
  const lines: Line[] = SHARES[kind].map(([category, share, type]) => ({
    category,
    amount: round100(cappedAmount(input, share, type)),
    type,
  }));
  rescaleOthers(lines, kind, budget);
  const items: BudgetItem[] = lines
    .filter((l) => l.amount > 0)
    .map((l) => ({
      category: l.category,
      amount: l.amount,
      notes: `${Math.round((l.amount / budget) * 100)}% of budget · ${inr(l.amount / guests)} per guest`,
    }));
  const reserve = budget - lines.reduce((s, l) => s + l.amount, 0);
  if (reserve > 0) {
    const notes = 'Buffer for price changes and last-minute needs';
    items.push({ category: 'Contingency reserve', amount: reserve, notes });
  }
  // Tiny budgets: the food floor alone can exceed it, so apply the same safety net as the agents.
  if (reserve < 0) {
    const notes = 'Minimum 5% buffer';
    items.push({ category: 'Contingency reserve', amount: Math.ceil(budget * 0.05), notes });
    fitBudget({ schedule: [], checklist: [], budget: items }, budget);
  }
  return items;
}

export function ruleChecklist(input: EventInput, kind: Kind, daysUntil: number): ChecklistItem[] {
  const ctx: TaskContext = {
    kind,
    guests: input.guests,
    outdoor: isOutdoor(`${input.eventType} ${input.notes ?? ''}`),
  };
  return TASKS.filter(([, , , applies]) => applies(ctx)).map(([task, days, priority]) => ({
    task: task.replace('headcount', `headcount (${input.guests} guests)`),
    due: `T-${Math.max(0, Math.min(days, daysUntil))}d`,
    priority,
  }));
}

/** Builds a complete, validator-checked plan without any AI call. */
export function buildRulePlan(
  input: EventInput,
  today: string = todayIso(),
  startedAt = Date.now(),
): PlanResult {
  const kind = eventKind(input.eventType);
  const daysUntil = Math.max(0, daysBetween(today, input.date));
  const draft: PlanDraft = {
    schedule: ruleSchedule(input, kind),
    budget: ruleBudget(input, kind),
    checklist: ruleChecklist(input, kind, daysUntil),
  };
  const checks = runAllChecks(draft, { steps: STEPS, input, today });
  const what = `${input.eventType} for ${input.guests} guests on ${input.date}`;
  const result: PlanResult = {
    ...{ ...draft, input, steps: STEPS, risks: [], checks, audit: [], rounds: 0 },
    summary: `${what}: a rule-based plan (the AI agents were unavailable), checked by the same 5 validators.`,
    constraints: [`Stay within ${inr(input.budget)}`, `Keep a ${CONTINGENCY_SHARE * 100}% reserve`],
    verified: checks.every((c) => c.passed),
    ...{ model: 'rule-based planner', source: 'rules', generatedAt: new Date().toISOString() },
    durationMs: Date.now() - startedAt,
  };
  return finalizeResult(result, undefined, today);
}
