import { inr } from '../lib/format.js';
import { toMinutes } from '../lib/time.js';
import type { EventInput } from '../schemas/input.js';
import type { BudgetItem, ChecklistItem, ScheduleItem } from '../schemas/plan.js';
import { budgetTotal, isReserve, reserveTotal } from './budget.js';
import { isOutdoor } from './checklist.js';
import { DEFAULT_WINDOW, sortSchedule } from './schedule.js';

/** The parts of a plan the stress test needs. */
export interface StressPlan {
  input: EventInput;
  schedule: ScheduleItem[];
  budget: BudgetItem[];
  checklist: ChecklistItem[];
}

export type ScenarioId = 'vendor_cancels' | 'more_guests' | 'rain' | 'late_start';

export interface ScenarioResult {
  id: ScenarioId;
  title: string;
  passed: boolean;
  /** What the code found, with the numbers. */
  detail: string;
  /** How to make the plan survive it (AI-written when available, else a template). */
  mitigation?: string;
}

export interface StressReport {
  /** Share of scenarios the plan survives, 0–100. */
  resilience: number;
  scenarios: ScenarioResult[];
  /** 'ai' when the mitigations came from the model, 'rules' for the templates. */
  mitigationSource?: 'ai' | 'rules';
}

/** Shock sizes, documented in implementation.md ("Stress test"). */
export const STRESS = { rebookPremium: 0.2, extraGuests: 0.2, delayMinutes: 45 } as const;

const FOOD_RE = /food|cater|meal|lunch|dinner|snack|refresh|cake|buffet/i;
const RAIN_RE = /rain|weather|canopy|tent|shamiana|backup venue|indoor backup|umbrella/i;

function vendorCancels({ input, budget }: StressPlan): ScenarioResult {
  const lines = budget.filter((b) => !isReserve(b));
  const biggest = lines.reduce<BudgetItem | undefined>(
    (a, b) => (!a || b.amount > a.amount ? b : a),
    undefined,
  );
  const need = Math.ceil((biggest?.amount ?? 0) * STRESS.rebookPremium);
  const reserve = reserveTotal(budget, input.budget);
  return {
    id: 'vendor_cancels',
    title: `Your biggest vendor cancels (${biggest?.category ?? 'none'})`,
    passed: reserve >= need,
    detail: `A last-minute replacement costs about ${STRESS.rebookPremium * 100}% more: ${inr(need)} extra, against ${inr(reserve)} in reserve.`,
  };
}

function moreGuests({ input, budget }: StressPlan): ScenarioResult {
  const extra = Math.ceil(input.guests * STRESS.extraGuests);
  const food = budgetTotal(budget.filter((b) => FOOD_RE.test(b.category)));
  const need = Math.ceil((food / input.guests) * extra);
  const reserve = reserveTotal(budget, input.budget);
  return {
    id: 'more_guests',
    title: `${extra} more guests turn up (+${STRESS.extraGuests * 100}%)`,
    passed: reserve >= need,
    detail: `Feeding them at the planned rate costs ${inr(need)}, against ${inr(reserve)} in reserve.`,
  };
}

function rain({ input, checklist }: StressPlan): ScenarioResult {
  const outdoor = isOutdoor(`${input.eventType} ${input.notes ?? ''}`);
  const covered = checklist.some((c) => RAIN_RE.test(c.task));
  return {
    id: 'rain',
    title: 'It rains on the day',
    passed: !outdoor || covered,
    detail: rainDetail(outdoor, covered),
  };
}

function lateStart({ input, schedule }: StressPlan): ScenarioResult {
  const end = toMinutes(input.endTime ?? DEFAULT_WINDOW.end);
  const last = sortSchedule(schedule).at(-1);
  const finish = last ? toMinutes(last.time_end) + STRESS.delayMinutes : 0;
  const over = finish - end;
  return {
    id: 'late_start',
    title: `The first session starts ${STRESS.delayMinutes} minutes late`,
    passed: over <= 0,
    detail:
      over <= 0
        ? `Every slot still fits: the day now ends ${-over} min before the window closes.`
        : `The day would overrun the ${input.endTime ?? DEFAULT_WINDOW.end} end time by ${over} min unless a slot is shortened.`,
  };
}

/**
 * Stress-tests a finished plan against four real-world shocks, purely in code:
 * a vendor cancelling, 20% more guests, rain, and a 45-minute late start.
 * Resilience is the share of shocks the plan absorbs without changes.
 */
export function stressTest(plan: StressPlan): StressReport {
  const scenarios = [vendorCancels(plan), moreGuests(plan), rain(plan), lateStart(plan)];
  const passed = scenarios.filter((s) => s.passed).length;
  return { resilience: Math.round((passed / scenarios.length) * 100), scenarios };
}

/** Fallback mitigations used when the AI is unavailable. */
export const TEMPLATE_MITIGATIONS: Record<ScenarioId, string> = {
  vendor_cancels:
    'Raise the contingency line, and shortlist a backup vendor with a quote before the event.',
  more_guests: 'Ask the caterer for a 20% surge option and move some of the reserve into food.',
  rain: 'Book a canopy or an indoor backup space, and add it to the checklist.',
  late_start:
    'Shorten the longest session by the delay, or give the day a 30-minute buffer before the end time.',
};

function rainDetail(outdoor: boolean, covered: boolean): string {
  if (!outdoor)
    return 'The brief does not mention an outdoor venue, so rain mainly affects travel.';
  return covered
    ? 'The checklist already books a canopy or indoor backup.'
    : 'The event is outdoors and nothing in the checklist covers rain.';
}
