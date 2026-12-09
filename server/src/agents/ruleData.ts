import type { ChecklistItem, Step } from '../schemas/plan.js';
import { LARGE_EVENT_GUESTS } from '../validators/index.js';

/** Templates for the rule-based planner (data only; the logic is in rulePlanner.ts). */

export type Kind = 'workshop' | 'fest' | 'party' | 'general';

export const KIND_RE: [Kind, RegExp][] = [
  ['workshop', /workshop|seminar|conference|training|talk|summit|bootcamp|meetup|webinar/i],
  ['fest', /fest|festival|concert|hackathon|competition|cultural|sports|tournament|expo/i],
  ['party', /birthday|wedding|anniversary|party|reception|baby shower|engagement|farewell/i],
];

export const DEFAULTS: Record<Kind, { start: string; hours: number }> = {
  workshop: { start: '10:00', hours: 6 },
  fest: { start: '09:00', hours: 9 },
  party: { start: '18:00', hours: 4 },
  general: { start: '10:00', hours: 5 },
};

/** Slots as shares of the event window: [activity, owner, share]. */
export const SLOTS: Record<Kind, [string, string, number][]> = {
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
export const SHARES: Record<Kind, [string, number, 'food' | 'venue' | 'other'][]> = {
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
export const CONTINGENCY_SHARE = 0.1;

export interface TaskContext {
  kind: Kind;
  guests: number;
  outdoor: boolean;
}

/** Checklist templates: [task, ideal days before, priority, when it applies]. */
export const TASKS: [string, number, ChecklistItem['priority'], (c: TaskContext) => boolean][] = [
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

export const STEPS: Step[] = [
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
