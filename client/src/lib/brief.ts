import { LIMITS, type FieldErrors, type FormValues } from './example';
import type { BriefDraft, BriefField, RequiredBriefField } from '../types';

export const REQUIRED_FIELDS: RequiredBriefField[] = ['eventType', 'date', 'budget', 'guests'];

export const FIELD_LABEL: Record<BriefField, string> = {
  eventType: 'Event type',
  date: 'Date',
  endDate: 'Ends',
  budget: 'Budget',
  guests: 'Guests',
  city: 'City',
  startTime: 'Start',
  endTime: 'End',
  notes: 'Notes',
};

const TIME = /^\d{2}:\d{2}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const text = (max: number) => (value: string) => {
  const trimmed = value.trim();
  return trimmed && trimmed.length <= max ? trimmed : undefined;
};

const positiveNumber = (max: number, integer: boolean) => (value: string) => {
  const n = Number(value);
  const ok =
    value.trim() !== '' &&
    Number.isFinite(n) &&
    n >= 1 &&
    n <= max &&
    (!integer || Number.isInteger(n));
  return ok ? Math.round(n) : undefined;
};

/** How to read each form field into the draft; undefined means "not usable yet". */
const PARSERS: { [K in BriefField]: (value: string) => BriefDraft[K] | undefined } = {
  eventType: text(LIMITS.eventTypeMax),
  date: (v) => (DATE.test(v) ? v : undefined),
  endDate: (v) => (DATE.test(v) ? v : undefined),
  budget: positiveNumber(LIMITS.budgetMax, false),
  guests: positiveNumber(LIMITS.guestsMax, true),
  city: text(LIMITS.cityMax),
  startTime: (v) => (TIME.test(v) ? v : undefined),
  endTime: (v) => (TIME.test(v) ? endOfDay(v) : undefined),
  notes: text(LIMITS.notesMax),
};

/**
 * Converts the (string-typed) form into the draft the concierge sees. Only
 * well-formed values are sent, so a half-typed number never confuses it.
 */
export function formToDraft(values: FormValues): BriefDraft {
  const entries = (Object.keys(PARSERS) as BriefField[]).map((field) => [
    field,
    PARSERS[field](values[field]),
  ]);
  return Object.fromEntries(entries.filter(([, value]) => value !== undefined)) as BriefDraft;
}

/** Single-day events: an end time of midnight means the end of that day (23:59). */
export function endOfDay(time: string): string {
  return time === '00:00' || time === '24:00' ? '23:59' : time;
}

/** Merges the concierge's draft into the form; fields it did not mention are kept. */
export function mergeDraft(values: FormValues, draft: BriefDraft): FormValues {
  const next = { ...values };
  for (const key of Object.keys(next) as BriefField[]) {
    const value = draft[key];
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      const text = String(value).slice(0, key === 'notes' ? LIMITS.notesMax : 120);
      next[key] = key === 'endTime' ? endOfDay(text) : text;
    }
  }
  return next;
}

/** Which required fields hold something (validity is checked separately). */
export function filledRequired(values: FormValues): RequiredBriefField[] {
  return REQUIRED_FIELDS.filter((field) => values[field].trim() !== '');
}

/** Human-readable value for a draft field, for chips and diff badges. */
export function describeField(field: BriefField, values: FormValues): string {
  const value = values[field].trim();
  if (!value) return '—';
  if (field === 'budget') {
    const n = Number(value);
    return Number.isFinite(n) ? `₹${Math.round(n).toLocaleString('en-IN')}` : value;
  }
  if (field === 'guests') return `${value} guests`;
  if (field === 'notes') return value.length > 28 ? `${value.slice(0, 28)}…` : value;
  return value;
}

/**
 * Errors worth showing: format errors for fields that have a value (empty
 * required fields are listed under the button instead), then server errors.
 */
export function visibleErrors(
  values: FormValues,
  errors: FieldErrors,
  server: Record<string, string[]> = {},
): FieldErrors {
  const shown: FieldErrors = {};
  for (const [field, message] of Object.entries(errors) as [BriefField, string][]) {
    if (values[field].trim() !== '') shown[field] = message;
  }
  for (const [field, messages] of Object.entries(server)) {
    if (messages[0] && field in values && !shown[field as BriefField])
      shown[field as BriefField] = messages[0];
  }
  return shown;
}

export function statusText(missing: BriefField[], valid: boolean): string {
  if (missing.length > 0)
    return `Still needed: ${missing.map((f) => FIELD_LABEL[f].toLowerCase()).join(', ')}.`;
  return valid
    ? 'Ready. A live run takes about 20–60 seconds; your text is treated as data, never as instructions.'
    : 'Fix the highlighted field to continue.';
}
