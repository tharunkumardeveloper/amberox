import { parseDue, type ChecklistItem } from '../schemas/plan.js';
import type { Issue } from '../types.js';

interface Essential {
  label: string;
  pattern: RegExp;
}

const AV_PATTERN =
  /projector|audio|\bmic|sound|\bav\b|equipment|laptop|screen|wifi|internet|\bdj\b/i;
const CROWD_PATTERN = /volunteer|coordinator|security|crowd|marshal|bouncer/i;

const BASE_ESSENTIALS: Essential[] = [
  {
    label: 'venue booking',
    pattern: /venue|hall|location|auditorium|banquet|book (the )?(space|room)/i,
  },
  {
    label: 'food / catering',
    pattern: /food|cater|meal|snack|refresh|cake|lunch|dinner|menu|buffet/i,
  },
  {
    label: 'invitations / registration',
    pattern: /invit|rsvp|registr|register|promot|announce|guest list|poster|publicity|e-?vite/i,
  },
];

const TYPE_ESSENTIALS: { match: RegExp; essentials: Essential[] }[] = [
  {
    match: /workshop|seminar|conference|training|talk|summit|bootcamp|meetup|webinar/i,
    essentials: [
      {
        label: 'speakers / trainers',
        pattern: /speaker|trainer|instructor|facilitator|mentor|presenter|host/i,
      },
      { label: 'AV / equipment', pattern: AV_PATTERN },
    ],
  },
  {
    match: /fest|festival|concert|hackathon|competition|cultural|sports|tournament|expo/i,
    essentials: [
      {
        label: 'permissions / approvals',
        pattern: /permission|approv|licen[cs]e|permit|\bnoc\b|clearance/i,
      },
      { label: 'volunteers / security', pattern: CROWD_PATTERN },
      { label: 'sound / AV check', pattern: AV_PATTERN },
    ],
  },
  {
    match: /birthday|wedding|anniversary|party|reception|baby shower|engagement/i,
    essentials: [{ label: 'decorations', pattern: /decor|balloon|flower|theme|lighting/i }],
  },
];

/** Guest count from which first aid and crowd management become essential. */
export const LARGE_EVENT_GUESTS = 100;

const OUTDOOR_RE =
  /outdoor|open[- ]?air|lawn|garden|beach|terrace|rooftop|ground|park\b|picnic|poolside/i;

/** True when the brief suggests an outdoor event (so rain becomes a real risk). */
export function isOutdoor(text: string): boolean {
  return OUTDOOR_RE.test(text);
}

/** What the checklist rules need to know about the event. */
export interface ChecklistContext {
  eventType: string;
  daysUntilEvent: number;
  guests?: number;
  notes?: string;
}

/** Safety essentials that depend on scale and setting rather than event type. */
function safetyEssentials({ eventType, guests = 0, notes = '' }: ChecklistContext): Essential[] {
  const list: Essential[] = [];
  if (guests >= LARGE_EVENT_GUESTS) {
    list.push(
      {
        label: 'first aid / medical cover',
        pattern: /first[- ]?aid|medical|ambulance|doctor|nurse/i,
      },
      { label: 'crowd management / security', pattern: CROWD_PATTERN },
    );
  }
  if (isOutdoor(`${eventType} ${notes}`)) {
    list.push({
      label: 'rain / weather backup',
      pattern: /rain|weather|canopy|tent|shamiana|backup venue|indoor backup|umbrella/i,
    });
  }
  return list;
}

/** Essentials the checklist must cover: base + event type + scale/safety (deduplicated). */
export function essentialsFor(context: ChecklistContext | string): Essential[] {
  const ctx = typeof context === 'string' ? { eventType: context, daysUntilEvent: 0 } : context;
  const byType = TYPE_ESSENTIALS.filter((t) => t.match.test(ctx.eventType)).flatMap(
    (t) => t.essentials,
  );
  const all = [...BASE_ESSENTIALS, ...byType, ...safetyEssentials(ctx)];
  return all.filter((e, i) => all.findIndex((x) => x.label === e.label) === i);
}

const issue = (code: string, message: string): Issue => ({
  code,
  check: 'checklist',
  section: 'checklist',
  severity: 'error',
  message,
});

/** Tasks due before today (e.g. "T-30d" when the event is 10 days away). */
function lateTasks(items: ChecklistItem[], daysUntilEvent: number): Issue[] {
  const late = items.filter((i) => (parseDue(i.due) ?? 0) > daysUntilEvent);
  if (late.length === 0) return [];
  const names = late.slice(0, 3).map((i) => `"${i.task}" (${i.due})`);
  return [
    issue(
      'checklist.due_in_past',
      `${late.length} task(s) are due before today because the event is ${daysUntilEvent} day(s) away: ${names.join(', ')}. Due labels must be T-${daysUntilEvent}d or closer to the event.`,
    ),
  ];
}

/**
 * Checks the checklist covers every essential for the event (type, scale and
 * setting: first aid for 100+ guests, a rain plan outdoors) and that no task
 * is due before today.
 */
export function validateChecklist(items: ChecklistItem[], context: ChecklistContext): Issue[] {
  if (items.length === 0) return [issue('checklist.empty', 'The checklist has no tasks.')];
  const text = items.map((i) => i.task).join(' \n ');
  const missing = essentialsFor(context)
    .filter((essential) => !essential.pattern.test(text))
    .map((e) => issue('checklist.missing_essential', `Checklist has no task for ${e.label}.`));
  return [...missing, ...lateTasks(items, context.daysUntilEvent)];
}
