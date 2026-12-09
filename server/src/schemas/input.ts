import { z } from 'zod';
import { todayIso } from '../lib/time.js';

/** Hard limits for user-supplied fields. Exported so tests and docs stay in sync. */
export const INPUT_LIMITS = {
  eventTypeMax: 80,
  cityMax: 60,
  notesMax: 300,
  guestsMin: 1,
  guestsMax: 5000,
  budgetMax: 100_000_000, // ₹10 crore
} as const;

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Events are single-day, so an end time of midnight ("00:00" or "24:00", e.g.
 * "until 12 at night") means the end of that day, not its start.
 */
export function endOfDay(value: unknown): unknown {
  return value === '00:00' || value === '24:00' ? '23:59' : value;
}
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// ASCII control characters except tab, newline and carriage return.
// eslint-disable-next-line no-control-regex -- stripping control characters is the point
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Removes control characters and our own prompt delimiters from free text so a
 * user can never close the DATA block early (prompt-injection guard, layer 1).
 */
export function cleanText(value: string): string {
  return value
    .replace(CONTROL_CHARS, '')
    .replace(/<\/?\s*(?:event_data|draft|conversation|brief)\b[^>]*>/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const text = (max: number) => z.string().transform(cleanText).pipe(z.string().max(max));

const dateField = (today: () => string) =>
  z
    .string()
    .regex(DATE_RE, 'Date must be YYYY-MM-DD')
    .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), 'Invalid date')
    .refine((d) => d >= today(), 'Date must be today or later');

const budgetField = z.coerce
  .number({ error: 'Budget must be a number' })
  .finite()
  .positive('Budget must be positive')
  .max(INPUT_LIMITS.budgetMax, 'Budget is too large')
  .transform((n) => Math.round(n));

const guestsField = z.coerce
  .number({ error: 'Guests must be a number' })
  .int('Guests must be a whole number')
  .min(INPUT_LIMITS.guestsMin, 'At least 1 guest')
  .max(INPUT_LIMITS.guestsMax, `At most ${INPUT_LIMITS.guestsMax} guests`);

const timeField = z.string().regex(TIME_RE, 'Use HH:MM (24h)');

/**
 * Builds the event-input schema. `today` is injectable so "date must be today
 * or later" can be tested deterministically.
 */
export function makeEventInputSchema(today: () => string = todayIso) {
  return z
    .object({
      eventType: text(INPUT_LIMITS.eventTypeMax).pipe(z.string().min(1, 'Event type is required')),
      date: dateField(today),
      budget: budgetField,
      guests: guestsField,
      city: text(INPUT_LIMITS.cityMax).optional(),
      endDate: z.string().regex(DATE_RE, 'End date must be YYYY-MM-DD').optional(),
      startTime: timeField.optional(),
      endTime: z.preprocess(endOfDay, timeField).optional(),
      notes: text(INPUT_LIMITS.notesMax).optional(),
    })
    .strict()
    .refine((v) => !v.endDate || v.endDate >= v.date, {
      message: 'End date must be on or after the start date',
      path: ['endDate'],
    })
    .refine((v) => !(v.startTime && v.endTime) || v.endDate || v.endTime > v.startTime, {
      message: 'End time must be after start time',
      path: ['endTime'],
    });
}

export const eventInputSchema = makeEventInputSchema();
export type EventInput = z.infer<typeof eventInputSchema>;
