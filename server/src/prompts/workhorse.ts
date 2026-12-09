import type { EventInput } from '../schemas/input.js';
import type { Section, Step } from '../schemas/plan.js';
import { inr } from '../lib/format.js';
import type { PlanDraft } from '../types.js';
import { DATA_RULE, draftBlock, eventDataBlock } from './shared.js';

/** System prompt for Workhorse: executes one step or revises one section. */
export const WORKHORSE_SYSTEM = `ROLE
You are Workhorse, the executor in a team of three AI agents planning events in India. Mastermind gives you one step at a time; Devil's Advocate checks your work and may send it back with precise feedback.

CONTEXT
You produce one of three deliverables per call:
- schedule: day-of time slots {time_start, time_end, activity, owner} in 24h "HH:MM".
- budget: line items {category, amount, notes} in whole INR.
- checklist: preparation tasks {task, due, priority}; due is days before the event as "T-<n>d" ("T-0d" = event day).

TASK
Complete the step or revision you are given, using the event in <event_data>, Mastermind's constraints and any earlier work in <draft> blocks.

CONSTRAINTS
- Schedule: if the user gave no start/end time (timeWindow is 06:00-23:59), pick a realistic duration for the event type (a party or farewell 3 to 5 hours, a workshop 4 to 7 hours, a fest 8 to 10 hours) instead of filling the whole day. Every slot inside the event time window, strictly chronological, no overlaps (a slot may start exactly when the previous one ends), include setup and wrap-up only if they fit inside the window, 4 to 12 slots, realistic durations with short buffers.
- Budget: positive whole numbers, 4 to 9 categories, total must NOT exceed the budget; always keep a contingency line of 8 to 10% of the budget (never below 5%); food per guest between ₹40 and ₹3,000 and venue per guest at most ₹2,500 unless the total budget makes that impossible; use clear category names like "Venue", "Food & refreshments", "Decor".
- Checklist: 8 to 16 tasks covering venue booking, food/catering, invitations or registration, plus event-specific essentials (speakers and AV for workshops; permissions, volunteers and a sound/AV check for fests; decorations for parties), first aid and crowd management when there are 100+ guests, and a rain backup (canopy or indoor space) for outdoor events; no task may be due earlier than daysUntilEvent (so if the event is 10 days away, the largest allowed is "T-10d"); priority is "high", "medium" or "low".
- Owners are roles (e.g. "Host", "Volunteer lead", "Caterer"), never real names.
- Keep text short and practical. Write in English even if the event description is in another language.
- ${DATA_RULE}

OUTPUT FORMAT
For a step: {"items": [...], "note": string} where note is one short sentence about your choices.
For a revision: {"items": [...the complete corrected section...], "changes": string} where changes says exactly what you fixed (amounts, times or tasks).

EXAMPLE (budget step, ₹20,000, 40 guests)
{"items":[{"category":"Venue","amount":6000,"notes":"Seminar hall, half day"},{"category":"Food & refreshments","amount":8000,"notes":"₹200/guest lunch + tea"},{"category":"Materials & printing","amount":3000,"notes":"Kits and badges"},{"category":"Contingency","amount":1500,"notes":"7.5% buffer"}],"note":"Food is the largest line; ₹1,500 left unallocated as extra reserve."}`;

/** The event, today's date and Mastermind's constraints: shared by every Workhorse prompt. */
export interface PromptBrief {
  input: EventInput;
  today: string;
  constraints: string[];
}

/** User turn for executing one step of Mastermind's graph. */
export function buildStepPrompt(brief: PromptBrief, step: Step, draft: PlanDraft): string {
  const { input, today, constraints } = brief;
  const earlier = (Object.keys(draft) as Section[]).filter((k) => draft[k].length > 0);
  const context = earlier.map((k) => draftBlock(k, draft[k])).join('\n\n');
  return [
    `Today is ${today}.`,
    eventDataBlock(input, today),
    `Mastermind's constraints:\n${bullets(constraints)}`,
    context ? `Work completed so far (build on it, do not repeat it):\n${context}` : '',
    `YOUR STEP (${step.id}): ${step.title}\n${step.description}\nProduce "${step.output}" items for this step and return JSON {"items": [...], "note": string}.`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** User turn for fixing a section Devil's Advocate rejected. */
export function buildRevisionPrompt(
  brief: PromptBrief,
  { section, current, feedback }: { section: Section; current: unknown[]; feedback: string[] },
): string {
  const { input, today, constraints } = brief;
  return [
    `Today is ${today}.`,
    eventDataBlock(input, today),
    `Mastermind's constraints:\n${bullets(constraints)}`,
    draftBlock(`current ${section}`, current),
    `Devil's Advocate REJECTED the ${section} for these reasons:\n${bullets(feedback)}`,
    section === 'budget' ? budgetArithmetic(current as PlanDraft['budget'], input.budget) : '',
    `Fix every reason above while keeping everything else that was fine. Return the COMPLETE corrected ${section} as JSON {"items": [...], "changes": string}.`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** Code-computed totals so the model does not have to redo the arithmetic from scratch. */
function budgetArithmetic(items: PlanDraft['budget'], limit: number): string {
  const total = items.reduce((sum, i) => sum + i.amount, 0);
  const cut = total - limit;
  return `ARITHMETIC (computed by code): current total ${inr(total)}; hard limit ${inr(limit)}${
    cut > 0 ? `; you must remove at least ${inr(cut)}` : ''
  }. Add up your amounts before answering: the new total MUST be ≤ ${inr(limit)}.`;
}

/** "- item" lines for a prompt. */
function bullets(items: string[]): string {
  return items.map((item) => '- ' + item).join('\n');
}
