import { addDays, todayIst } from './format';
import type { EventInput } from '../types';

/** Form state: every field is a string so inputs stay controlled. */
export interface FormValues {
  eventType: string;
  date: string;
  endDate: string;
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
  endDate: '',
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
    endDate: '',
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

type FieldCheck = (values: FormValues, today: string) => string | undefined;

function checkBudget({ budget: raw }: FormValues): string | undefined {
  const budget = Number(raw);
  if (!raw.trim()) return 'Enter your total budget in rupees.';
  if (!Number.isFinite(budget) || budget <= 0) return 'Budget must be above ₹0.';
  return budget > LIMITS.budgetMax ? 'That budget is above our ₹10 crore limit.' : undefined;
}

function checkGuests({ guests: raw }: FormValues): string | undefined {
  const guests = Number(raw);
  if (!raw.trim()) return 'How many guests are expected?';
  const valid =
    Number.isInteger(guests) && guests >= LIMITS.guestsMin && guests <= LIMITS.guestsMax;
  return valid
    ? undefined
    : `Guests must be a whole number from ${LIMITS.guestsMin} to ${LIMITS.guestsMax}.`;
}

/** One rule per field; each returns the message to show, or undefined when valid. */
const CHECKS: Partial<Record<keyof FormValues, FieldCheck>> = {
  eventType: ({ eventType }) => {
    const value = eventType.trim();
    if (!value) return 'Tell us what kind of event this is.';
    return value.length > LIMITS.eventTypeMax
      ? `Keep it under ${LIMITS.eventTypeMax} characters.`
      : undefined;
  },
  date: ({ date }, today) => {
    if (!date) return 'Pick the event date.';
    return date < today ? 'The date must be today or later.' : undefined;
  },
  budget: checkBudget,
  guests: checkGuests,
  city: ({ city }) =>
    city.trim().length > LIMITS.cityMax
      ? `Keep the city under ${LIMITS.cityMax} characters.`
      : undefined,
  notes: ({ notes }) =>
    notes.trim().length > LIMITS.notesMax
      ? `Keep notes under ${LIMITS.notesMax} characters.`
      : undefined,
  endDate: ({ date, endDate }) =>
    endDate && date && endDate < date
      ? 'The end date must be on or after the start date.'
      : undefined,
  endTime: ({ startTime, endTime, endDate }) =>
    !endDate && startTime && endTime && endTime <= startTime
      ? 'End time must be after the start time.'
      : undefined,
};

/** Builds the API input from form values that passed validation (optional fields only if set). */
function toInput(values: FormValues): EventInput {
  const optional = {
    city: values.city.trim(),
    endDate: values.endDate && values.endDate !== values.date ? values.endDate : '',
    startTime: values.startTime,
    endTime: values.endTime,
    notes: values.notes.trim(),
  };
  return {
    eventType: values.eventType.trim(),
    date: values.date,
    budget: Math.round(Number(values.budget)),
    guests: Number(values.guests),
    ...Object.fromEntries(Object.entries(optional).filter(([, v]) => v)),
  };
}

/**
 * Client-side validation mirroring the server's zod schema, so users get
 * instant feedback. The server still validates everything.
 */
export function validateForm(
  values: FormValues,
  today: string = todayIst(),
): { input?: EventInput; errors: FieldErrors } {
  const errors: FieldErrors = {};
  for (const [field, check] of Object.entries(CHECKS) as [keyof FormValues, FieldCheck][]) {
    const message = check(values, today);
    if (message) errors[field] = message;
  }
  return Object.keys(errors).length > 0 ? { errors } : { errors, input: toInput(values) };
}

/** Converts a validated input back to form values (used by "Retry"). */
export function inputToForm(input: EventInput): FormValues {
  return {
    eventType: input.eventType,
    date: input.date,
    endDate: input.endDate ?? '',
    budget: String(input.budget),
    guests: String(input.guests),
    city: input.city ?? '',
    startTime: input.startTime ?? '',
    endTime: input.endTime ?? '',
    notes: input.notes ?? '',
  };
}
