import { addDays, todayIst } from './format';
import type { EventInput } from '../types';

/** Form state: every field is a string so inputs stay controlled. */
export interface FormValues {
  eventType: string;
  date: string;
  budget: string;
  guests: string;
  city: string;
  startTime: string;
  endTime: string;
  notes: string;
}

export const EMPTY_FORM: FormValues = {
  eventType: '',
  date: '',
  budget: '',
  guests: '',
  city: '',
  startTime: '',
  endTime: '',
  notes: '',
};

/** The "Try an example" preset: a college tech fest for 200 guests on ₹50,000. */
export function exampleForm(): FormValues {
  return {
    eventType: 'College tech fest',
    date: addDays(todayIst(), 30),
    budget: '50000',
    guests: '200',
    city: 'Chennai',
    startTime: '09:00',
    endTime: '18:00',
    notes: 'Hackathon, 3 workshops, prize ceremony',
  };
}

export const LIMITS = {
  eventTypeMax: 80,
  cityMax: 60,
  notesMax: 300,
  guestsMin: 1,
  guestsMax: 5000,
  budgetMax: 100_000_000,
} as const;

export type FieldErrors = Partial<Record<keyof FormValues, string>>;

/**
 * Client-side validation mirroring the server's zod schema, so users get
 * instant feedback. The server still validates everything.
 */
export function validateForm(
  values: FormValues,
  today: string = todayIst(),
): { input?: EventInput; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const eventType = values.eventType.trim();
  const budget = Number(values.budget);
  const guests = Number(values.guests);

  if (!eventType) errors.eventType = 'Tell us what kind of event this is.';
  else if (eventType.length > LIMITS.eventTypeMax)
    errors.eventType = `Keep it under ${LIMITS.eventTypeMax} characters.`;

  if (!values.date) errors.date = 'Pick the event date.';
  else if (values.date < today) errors.date = 'The date must be today or later.';

  if (!values.budget.trim()) errors.budget = 'Enter your total budget in rupees.';
  else if (!Number.isFinite(budget) || budget <= 0) errors.budget = 'Budget must be above ₹0.';
  else if (budget > LIMITS.budgetMax) errors.budget = 'That budget is above our ₹10 crore limit.';

  if (!values.guests.trim()) errors.guests = 'How many guests are expected?';
  else if (!Number.isInteger(guests) || guests < LIMITS.guestsMin || guests > LIMITS.guestsMax)
    errors.guests = `Guests must be a whole number from ${LIMITS.guestsMin} to ${LIMITS.guestsMax}.`;

  if (values.city.trim().length > LIMITS.cityMax)
    errors.city = `Keep the city under ${LIMITS.cityMax} characters.`;
  if (values.notes.trim().length > LIMITS.notesMax)
    errors.notes = `Keep notes under ${LIMITS.notesMax} characters.`;
  if (values.startTime && values.endTime && values.endTime <= values.startTime)
    errors.endTime = 'End time must be after the start time.';

  if (Object.keys(errors).length > 0) return { errors };
  return {
    errors,
    input: {
      eventType,
      date: values.date,
      budget: Math.round(budget),
      guests,
      ...(values.city.trim() ? { city: values.city.trim() } : {}),
      ...(values.startTime ? { startTime: values.startTime } : {}),
      ...(values.endTime ? { endTime: values.endTime } : {}),
      ...(values.notes.trim() ? { notes: values.notes.trim() } : {}),
    },
  };
}

/** Converts a validated input back to form values (used by "Retry"). */
export function inputToForm(input: EventInput): FormValues {
  return {
    eventType: input.eventType,
    date: input.date,
    budget: String(input.budget),
    guests: String(input.guests),
    city: input.city ?? '',
    startTime: input.startTime ?? '',
    endTime: input.endTime ?? '',
    notes: input.notes ?? '',
  };
}
