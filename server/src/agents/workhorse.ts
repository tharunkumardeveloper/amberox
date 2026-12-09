import { callAgentJson } from '../lib/agentJson.js';
import type { LlmClient } from '../lib/llm.js';
import { buildRevisionPrompt, buildStepPrompt, WORKHORSE_SYSTEM } from '../prompts/workhorse.js';
import type { EventInput } from '../schemas/input.js';
import {
  parseDue,
  revisionOutputSchema,
  workhorseOutputSchema,
  type BudgetItem,
  type ChecklistItem,
  type ScheduleItem,
  type Section,
  type Step,
} from '../schemas/plan.js';
import type { PlanDraft } from '../types.js';
import { sortSchedule } from '../validators/schedule.js';

/** Any item Workhorse can produce (schedule slot, budget line or checklist task). */
export type SectionItem = ScheduleItem | BudgetItem | ChecklistItem;

export interface WorkhorseContext {
  llm: LlmClient;
  input: EventInput;
  today: string;
  constraints: string[];
  signal?: AbortSignal;
}

/** Executes one step of Mastermind's graph and returns the items it produced. */
export async function executeStep(
  ctx: WorkhorseContext,
  step: Step,
  draft: PlanDraft,
): Promise<{ items: SectionItem[]; note: string }> {
  return callAgentJson({
    agent: 'Workhorse',
    llm: ctx.llm,
    system: WORKHORSE_SYSTEM,
    prompt: buildStepPrompt(ctx, step, draft),
    schema: workhorseOutputSchema(step.output),
    temperature: 0.4,
    tier: 'fast',
    signal: ctx.signal,
  });
}

/** A section Devil's Advocate sent back, with the reasons. */
export interface RevisionRequest {
  section: Section;
  current: PlanDraft[Section];
  feedback: string[];
}

/** Rewrites a rejected section using Devil's Advocate's feedback. */
export async function reviseSection(
  ctx: WorkhorseContext,
  request: RevisionRequest,
): Promise<{ items: SectionItem[]; changes: string }> {
  const { section } = request;
  return callAgentJson({
    agent: 'Workhorse',
    llm: ctx.llm,
    system: WORKHORSE_SYSTEM,
    prompt: buildRevisionPrompt(ctx, request),
    schema: revisionOutputSchema(section),
    temperature: 0.2,
    tier: 'fast',
    signal: ctx.signal,
  });
}

function mergeBudget(items: BudgetItem[]): BudgetItem[] {
  const byCategory = new Map<string, BudgetItem>();
  for (const item of items) {
    const key = item.category.trim().toLowerCase();
    const amount = Math.round(item.amount);
    const existing = byCategory.get(key);
    if (existing) {
      existing.amount += amount;
      existing.notes = [existing.notes, item.notes].filter(Boolean).join('; ').slice(0, 200);
    } else {
      byCategory.set(key, { ...item, amount });
    }
  }
  return [...byCategory.values()];
}

function mergeChecklist(items: ChecklistItem[]): ChecklistItem[] {
  const seen = new Set<string>();
  return items
    .filter((item) => {
      const key = item.task.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => (parseDue(b.due) ?? 0) - (parseDue(a.due) ?? 0));
}

/**
 * Writes a section into the draft, normalised deterministically: schedule sorted chronologically,
 * budget lines merged by category and rounded to whole rupees, checklist
 * de-duplicated and ordered from earliest task to event day.
 */
export function normalizeSection(draft: PlanDraft, section: Section, items: SectionItem[]): void {
  switch (section) {
    case 'schedule':
      draft.schedule = sortSchedule(items as ScheduleItem[]);
      break;
    case 'budget':
      draft.budget = mergeBudget(items as BudgetItem[]);
      break;
    default:
      draft.checklist = mergeChecklist(items as ChecklistItem[]);
  }
}
