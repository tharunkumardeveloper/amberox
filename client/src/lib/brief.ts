import { LIMITS, type FormValues } from './example';
import type { BriefDraft, BriefField, RequiredBriefField } from '../types';

export const REQUIRED_FIELDS: RequiredBriefField[] = ['eventType', 'date', 'budget', 'guests'];

export const FIELD_LABEL: Record<BriefField, string> = {
  eventType: 'Event type',
  date: 'Date',
  budget: 'Budget',
  guests: 'Guests',
  city: 'City',
  startTime: 'Start',
  endTime: 'End',
  notes: 'Notes',
};

const TIME = /^\d{2}:\d{2}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Converts the (string-typed) form into the draft the concierge sees. Only
 * well-formed values are sent, so a half-typed number never confuses it.
 */
export function formToDraft(values: FormValues): BriefDraft {
  const draft: BriefDraft = {};
  const text = (value: string, max: number) => {
    const trimmed = value.trim();
    return trimmed && trimmed.length <= max ? trimmed : undefined;
  };
  const eventType = text(values.eventType, LIMITS.eventTypeMax);
  if (eventType) draft.eventType = eventType;
  if (DATE.test(values.date)) draft.date = values.date;
  const budget = Number(values.budget);
  if (values.budget.trim() && Number.isFinite(budget) && budget > 0 && budget <= LIMITS.budgetMax)
    draft.budget = Math.round(budget);
  const guests = Number(values.guests);
  if (values.guests.trim() && Number.isInteger(guests) && guests >= 1 && guests <= LIMITS.guestsMax)
    draft.guests = guests;
  const city = text(values.city, LIMITS.cityMax);
  if (city) draft.city = city;
  if (TIME.test(values.startTime)) draft.startTime = values.startTime;
  if (TIME.test(values.endTime)) draft.endTime = endOfDay(values.endTime);
  const notes = text(values.notes, LIMITS.notesMax);
  if (notes) draft.notes = notes;
  return draft;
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
