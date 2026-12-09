import { z } from 'zod';

/**
 * Zod schemas for every JSON payload an agent may return. Each model response
 * is parsed with one of these; anything that does not match is rejected and
 * retried once (see lib/agentJson.ts).
 */

export const SECTIONS = ['schedule', 'budget', 'checklist'] as const;
export const sectionSchema = z.enum(SECTIONS);
export type Section = z.infer<typeof sectionSchema>;

const shortText = (max: number) => z.string().trim().min(1).max(max);
const HHMM = /^([01]?\d|2[0-3]):[0-5]\d$/;

/** Pads "9:30" to "09:30" so string comparison and display stay consistent. */
const timeString = z
  .string()
  .trim()
  .regex(HHMM, 'Time must be HH:MM (24h)')
  .transform((t) => t.padStart(5, '0'));

/** One unit of work in Mastermind's dependency graph. */
export const stepSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-z0-9_-]{1,20}$/i, 'Step id must be short and alphanumeric'),
  title: shortText(80),
  description: shortText(240),
  dependsOn: z.array(z.string().trim()).max(8),
  assignedTo: z.literal('workhorse'),
  output: sectionSchema,
});
export type Step = z.infer<typeof stepSchema>;

export const mastermindOutputSchema = z.object({
  summary: shortText(300),
  steps: z.array(stepSchema).min(3).max(8),
  constraints: z.array(shortText(200)).min(1).max(8),
});
export type MastermindOutput = z.infer<typeof mastermindOutputSchema>;

export const scheduleItemSchema = z.object({
  time_start: timeString,
  time_end: timeString,
  activity: shortText(120),
  owner: shortText(60),
});
export type ScheduleItem = z.infer<typeof scheduleItemSchema>;

export const budgetItemSchema = z.object({
  category: shortText(60),
  amount: z.number().finite(),
  notes: z.string().trim().max(200),
});
export type BudgetItem = z.infer<typeof budgetItemSchema>;

/**
 * Parses relative due labels such as "T-14d", "T-14 days", "14 days before"
 * or "Day of event" into whole days before the event. Returns null if unknown.
 */
export function parseDue(label: string): number | null {
  // Collapse whitespace first (bounded input), so the patterns below stay linear.
  const s = label.slice(0, 60).trim().toLowerCase().replace(/\s+/g, ' ');
  if (/^(day of( the)? event|event day|on the day|t-?0d?)$/.test(s)) return 0;
  const match = /^(?:t ?- ?)?(\d{1,3}) ?(?:days?|d)?(?: before(?: the event)?)?$/.exec(s);
  return match ? Number(match[1]) : null;
}

export const checklistItemSchema = z.object({
  task: shortText(140),
  due: z
    .string()
    .refine((v) => parseDue(v) !== null, 'Due must look like "T-14d" (days before event)')
    .transform((v) => `T-${parseDue(v)}d`),
  priority: z.enum(['high', 'medium', 'low']),
});
export type ChecklistItem = z.infer<typeof checklistItemSchema>;

export const sectionItemSchemas = {
  schedule: scheduleItemSchema,
  budget: budgetItemSchema,
  checklist: checklistItemSchema,
} as const;

/** Workhorse output for one step: the items it produced plus a short note. */
export function workhorseOutputSchema<S extends Section>(section: S) {
  return z.object({
    items: z.array(sectionItemSchemas[section]).min(1).max(30),
    note: z.string().trim().max(240),
  });
}

/** Workhorse output for a revision: the full replacement section plus what changed. */
export function revisionOutputSchema<S extends Section>(section: S) {
  return z.object({
    items: z.array(sectionItemSchemas[section]).min(1).max(40),
    changes: shortText(300),
  });
}

export const riskSchema = z.object({
  section: z.enum(['schedule', 'budget', 'checklist', 'general']),
  severity: z.enum(['high', 'medium', 'low']),
  issue: shortText(200),
  suggestion: shortText(200),
  blocking: z.boolean(),
});
export type Risk = z.infer<typeof riskSchema>;

export const reviewOutputSchema = z.object({
  verdict: z.enum(['approve', 'revise']),
  risks: z.array(riskSchema).max(6),
});
export type ReviewOutput = z.infer<typeof reviewOutputSchema>;
