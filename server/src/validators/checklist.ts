import { parseDue, type ChecklistItem } from '../schemas/plan.js';
import type { Issue } from '../types.js';

interface Essential {
  label: string;
  pattern: RegExp;
}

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
      {
        label: 'AV / equipment',
        pattern: /projector|audio|\bmic|sound|\bav\b|equipment|laptop|screen|wifi|internet/i,
      },
    ],
  },
  {
    match: /fest|festival|concert|hackathon|competition|cultural|sports|tournament|expo/i,
    essentials: [
      {
        label: 'permissions / approvals',
        pattern: /permission|approv|licen[cs]e|permit|\bnoc\b|clearance/i,
      },
      { label: 'volunteers / security', pattern: /volunteer|coordinator|security|crowd|marshal/i },
    ],
  },
  {
    match: /birthday|wedding|anniversary|party|reception|baby shower|engagement/i,
    essentials: [{ label: 'decorations', pattern: /decor|balloon|flower|theme|lighting/i }],
  },
];

/** Essentials the checklist must cover for this event type (base + type-specific). */
export function essentialsFor(eventType: string): Essential[] {
  const extra = TYPE_ESSENTIALS.filter((t) => t.match.test(eventType)).flatMap((t) => t.essentials);
  return [...BASE_ESSENTIALS, ...extra];
}

const issue = (code: string, message: string): Issue => ({
  code,
  check: 'checklist',
  section: 'checklist',
  severity: 'error',
  message,
});

/**
 * Checks the checklist covers every essential for the event type and that no
 * task is due before today (e.g. "T-30d" when the event is 10 days away).
 */
export function validateChecklist(
  items: ChecklistItem[],
  eventType: string,
  daysUntilEvent: number,
): Issue[] {
  if (items.length === 0) return [issue('checklist.empty', 'The checklist has no tasks.')];

  const issues: Issue[] = [];
  const text = items.map((i) => i.task).join(' \n ');
  for (const essential of essentialsFor(eventType)) {
    if (!essential.pattern.test(text)) {
      issues.push(
        issue('checklist.missing_essential', `Checklist has no task for ${essential.label}.`),
      );
    }
  }

  const late = items.filter((i) => (parseDue(i.due) ?? 0) > daysUntilEvent);
  if (late.length > 0) {
    const names = late.slice(0, 3).map((i) => `"${i.task}" (${i.due})`);
    issues.push(
      issue(
        'checklist.due_in_past',
        `${late.length} task(s) are due before today because the event is ${daysUntilEvent} day(s) away: ${names.join(', ')}. Due labels must be T-${daysUntilEvent}d or closer to the event.`,
      ),
    );
  }
  return issues;
}
