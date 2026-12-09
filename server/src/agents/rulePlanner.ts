import { inr } from '../lib/format.js';
import { finalizeResult } from './finalize.js';
import { daysBetween, toMinutes, todayIso } from '../lib/time.js';
import type { EventInput } from '../schemas/input.js';
import type { BudgetItem, ChecklistItem, ScheduleItem, Step } from '../schemas/plan.js';
import type { PlanDraft, PlanResult } from '../types.js';
import { isOutdoor, LARGE_EVENT_GUESTS, runAllChecks } from '../validators/index.js';
import { PER_GUEST_LIMITS } from '../validators/perGuest.js';

/**
 * Rule-based planner: a deterministic, zero-AI fallback used when every model
 * is unavailable (e.g. all free-tier quotas exhausted). It builds a plan from
 * templates per event kind and is checked by the SAME five validators, so the
 * "Verified" badge means exactly what it means for an AI plan. The UI labels
 * these plans clearly ("rule-based planner").
 */

type Kind = 'workshop' | 'fest' | 'party' | 'general';

const KIND_RE: [Kind, RegExp][] = [
  ['workshop', /workshop|seminar|conference|training|talk|summit|bootcamp|meetup|webinar/i],
  ['fest', /fest|festival|concert|hackathon|competition|cultural|sports|tournament|expo/i],
  ['party', /birthday|wedding|anniversary|party|reception|baby shower|engagement|farewell/i],
];

export function eventKind(eventType: string): Kind {
  return KIND_RE.find(([, re]) => re.test(eventType))?.[0] ?? 'general';
}

const DEFAULTS: Record<Kind, { start: string; hours: number }> = {
  workshop: { start: '10:00', hours: 6 },
  fest: { start: '09:00', hours: 9 },
  party: { start: '18:00', hours: 4 },
  general: { start: '10:00', hours: 5 },
};

/** Slots as shares of the event window: [activity, owner, share]. */
const SLOTS: Record<Kind, [string, string, number][]> = {
  workshop: [
    ['Registration and welcome', 'Volunteer lead', 0.1],
    ['Session 1 with the speaker', 'Speaker', 0.3],
    ['Lunch break', 'Caterer', 0.15],
    ['Session 2: hands-on practice', 'Speaker', 0.3],
    ['Q&A, feedback and wrap-up', 'Host', 0.15],
  ],
  fest: [
    ['Registration and opening ceremony', 'Volunteer lead', 0.1],
    ['Morning events and competitions', 'Event coordinators', 0.3],
    ['Lunch break', 'Caterer', 0.1],
    ['Afternoon events and performances', 'Event coordinators', 0.3],
    ['Prize distribution and closing', 'Host', 0.2],
  ],
  party: [
    ['Guest arrival and welcome drinks', 'Host', 0.2],
    ['Games and entertainment', 'Entertainment lead', 0.3],
    ['Dinner', 'Caterer', 0.3],
    ['Cake, speeches and send-off', 'Host', 0.2],
  ],
  general: [
    ['Arrival and welcome', 'Host', 0.15],
    ['Main programme', 'Organiser', 0.45],
    ['Refreshment break', 'Caterer', 0.15],
    ['Closing and thank-you', 'Host', 0.25],
  ],
};

/** Budget shares; 'food' and 'venue' are capped per guest by the validators' limits. */
const SHARES: Record<Kind, [string, number, 'food' | 'venue' | 'other'][]> = {
  workshop: [
    ['Venue rental', 0.25, 'venue'],
    ['Food and refreshments', 0.3, 'food'],
    ['Speakers and trainers', 0.2, 'other'],
    ['AV equipment and wifi', 0.1, 'other'],
    ['Materials and printing', 0.05, 'other'],
  ],
  fest: [
    ['Venue and grounds', 0.25, 'venue'],
    ['Food and refreshments', 0.3, 'food'],
    ['Prizes and activities', 0.15, 'other'],
    ['Sound, stage and lighting', 0.15, 'other'],
    ['Marketing and registration', 0.05, 'other'],
  ],
  party: [
    ['Venue booking', 0.25, 'venue'],
    ['Food and cake', 0.4, 'food'],
    ['Decorations', 0.15, 'other'],
    ['Entertainment and music', 0.1, 'other'],
  ],
  general: [
    ['Venue booking', 0.3, 'venue'],
    ['Food and refreshments', 0.35, 'food'],
    ['Logistics and transport', 0.15, 'other'],
    ['Decorations', 0.1, 'other'],
  ],
};
const CONTINGENCY_SHARE = 0.1;

interface TaskContext {
  kind: Kind;
  guests: number;
  outdoor: boolean;
}

/** Checklist templates: [task, ideal days before, priority, when it applies]. */
const TASKS: [string, number, ChecklistItem['priority'], (c: TaskContext) => boolean][] = [
  [
    'Get permissions and approvals (NOC) from the institution',
    30,
    'high',
    (c) => c.kind === 'fest',
  ],
  ['Book the venue and confirm the floor plan', 30, 'high', () => true],
  [
    'Confirm speakers and trainers and their session topics',
    21,
    'high',
    (c) => c.kind === 'workshop',
  ],
  ['Send invitations and open registration / RSVP', 21, 'high', () => true],
  ['Finalise the catering menu and headcount', 14, 'high', () => true],
  ['Book a canopy or an indoor backup in case of rain', 10, 'high', (c) => c.outdoor],
  [
    'Order decorations and lighting',
    7,
    'medium',
    (c) => c.kind === 'party' || c.kind === 'general',
  ],
  [
    'Recruit volunteers and brief security / crowd marshals',
    7,
    'high',
    (c) => c.kind === 'fest' || c.guests >= LARGE_EVENT_GUESTS,
  ],
  [
    'Arrange a first aid kit and an on-call medical contact',
    3,
    'high',
    (c) => c.guests >= LARGE_EVENT_GUESTS,
  ],
  [
    'Test projector, mic, sound and wifi (AV check)',
    1,
    'high',
    (c) => c.kind === 'workshop' || c.kind === 'fest',
  ],
  ['Share the final schedule with everyone involved', 2, 'medium', () => true],
  ['Keep receipts and track spending against the budget', 0, 'medium', () => true],
  ['Day-of setup and a quick run-through', 0, 'high', () => true],
];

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

export function ruleBudget(input: EventInput, kind: Kind): BudgetItem[] {
  const { budget, guests } = input;
  const round100 = (n: number) => Math.max(0, Math.floor(n / 100) * 100);
  const shares = SHARES[kind];
  const lines = shares.map(([category, share, type]) => {
    let amount = budget * share;
    if (type === 'food') {
      // Enough to feed everyone when the budget allows, never implausibly much.
      const floor = Math.min(PER_GUEST_LIMITS.foodMin * 1.25 * guests, budget * 0.8);
      amount = Math.min(Math.max(amount, floor), PER_GUEST_LIMITS.foodMax * 0.9 * guests);
    }
    if (type === 'venue') amount = Math.min(amount, PER_GUEST_LIMITS.venueMax * 0.9 * guests);
    return { category, amount: round100(amount), type };
  });
  // Rescale the "other" lines into what food and venue left, keeping a 10% reserve.
  const fixed = lines.filter((l) => l.type !== 'other').reduce((s, l) => s + l.amount, 0);
  const otherShare = shares.filter(([, , t]) => t === 'other').reduce((s, [, x]) => s + x, 0);
  const room = Math.max(0, budget * (1 - CONTINGENCY_SHARE) - fixed);
  for (const line of lines) {
    if (line.type === 'other') {
      const share = shares.find(([c]) => c === line.category)?.[1] ?? 0;
      line.amount = round100(otherShare > 0 ? (room * share) / otherShare : 0);
    }
  }
  const allocated = lines.reduce((s, l) => s + l.amount, 0);
  const items: BudgetItem[] = lines
    .filter((l) => l.amount > 0)
    .map((l) => ({
      category: l.category,
      amount: l.amount,
      notes: `${Math.round((l.amount / budget) * 100)}% of budget · ${inr(l.amount / guests)} per guest`,
    }));
  const reserve = budget - allocated;
  if (reserve > 0) {
    items.push({
      category: 'Contingency reserve',
      amount: reserve,
      notes: 'Buffer for price changes and last-minute needs',
    });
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

const STEPS: Step[] = [
  {
    id: 'schedule',
    title: 'Draft Schedule',
    description: 'Template schedule for the event type, fitted to the time window',
    dependsOn: [],
    assignedTo: 'workhorse',
    output: 'schedule',
  },
  {
    id: 'budget',
    title: 'Allocate Budget',
    description: 'Percentage split with per-guest caps and a 10% reserve',
    dependsOn: [],
    assignedTo: 'workhorse',
    output: 'budget',
  },
  {
    id: 'checklist',
    title: 'Preparation Checklist',
    description: 'Essentials for the event type, due dates fitted to the time left',
    dependsOn: ['schedule', 'budget'],
    assignedTo: 'workhorse',
    output: 'checklist',
  },
];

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
  const checks = runAllChecks(draft, STEPS, input, today);
  const result: PlanResult = {
    ...draft,
    input,
    summary: `${input.eventType} for ${input.guests} guests on ${input.date}: a rule-based plan (the AI agents were unavailable), checked by the same 5 validators.`,
    steps: STEPS,
    constraints: [`Stay within ${inr(input.budget)}`, `Keep a ${CONTINGENCY_SHARE * 100}% reserve`],
    risks: [],
    checks,
    audit: [],
    verified: checks.every((c) => c.passed),
    rounds: 0,
    model: 'rule-based planner',
    source: 'rules',
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
  };
  return finalizeResult(result, undefined, today);
}
