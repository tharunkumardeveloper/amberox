/*
 * How might we make starting a plan effortless but safe?
 * → A short form with every limit explained inline, instant validation that
 *   mirrors the server's zod schema, and a one-click example.
 */
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import {
  exampleForm,
  LIMITS,
  validateForm,
  type FieldErrors,
  type FormValues,
} from '../lib/example';
import { todayIst } from '../lib/format';
import type { EventInput } from '../types';

interface EventFormProps {
  values: FormValues;
  onChange: (values: FormValues) => void;
  onSubmit: (input: EventInput) => void;
  serverErrors?: Record<string, string[]>;
  disabled?: boolean;
}

/** The event brief form: type, date, budget, guests and optional details. */
export function EventForm({ values, onChange, onSubmit, serverErrors, disabled }: EventFormProps) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const today = todayIst();

  const merged: FieldErrors = { ...errors };
  for (const [field, messages] of Object.entries(serverErrors ?? {})) {
    if (messages[0] && !merged[field as keyof FormValues]) {
      merged[field as keyof FormValues] = messages[0];
    }
  }

  const set = (field: keyof FormValues) => (value: string) => {
    const next = { ...values, [field]: value };
    onChange(next);
    if (submitted) setErrors(validateForm(next, today).errors);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    const result = validateForm(values, today);
    setErrors(result.errors);
    if (result.input) onSubmit(result.input);
    else {
      const first = Object.keys(result.errors)[0];
      if (first) document.getElementById(`field-${first}`)?.focus();
    }
  };

  const loadExample = () => {
    setErrors({});
    setSubmitted(false);
    onChange(exampleForm());
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="card p-5 sm:p-7"
      aria-labelledby="form-title"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="form-title" className="text-xl font-semibold">
            Your event brief
          </h2>
          <p className="text-sm text-stone-400">Fields marked * are required.</p>
        </div>
        <button type="button" className="btn-ghost" onClick={loadExample} disabled={disabled}>
          <span aria-hidden="true">✨</span> Try an example
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          name="eventType"
          label="Event type *"
          hint="e.g. College tech fest, workshop, birthday party"
          error={merged.eventType}
          counter={`${values.eventType.length}/${LIMITS.eventTypeMax}`}
          className="sm:col-span-2"
        >
          {(props) => (
            <input
              {...props}
              type="text"
              maxLength={LIMITS.eventTypeMax}
              value={values.eventType}
              onChange={(e) => set('eventType')(e.target.value)}
              autoComplete="off"
              placeholder="College tech fest"
            />
          )}
        </Field>
        <Field name="date" label="Date *" hint="Today or later" error={merged.date}>
          {(props) => (
            <input
              {...props}
              type="date"
              min={today}
              value={values.date}
              onChange={(e) => set('date')(e.target.value)}
            />
          )}
        </Field>
        <Field name="city" label="City" hint="Helps with local pricing" error={merged.city}>
          {(props) => (
            <input
              {...props}
              type="text"
              maxLength={LIMITS.cityMax}
              value={values.city}
              onChange={(e) => set('city')(e.target.value)}
              autoComplete="address-level2"
              placeholder="Chennai"
            />
          )}
        </Field>
        <Field
          name="budget"
          label="Budget (₹) *"
          hint="Total in Indian rupees"
          error={merged.budget}
        >
          {(props) => (
            <input
              {...props}
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={values.budget}
              onChange={(e) => set('budget')(e.target.value)}
              placeholder="50000"
            />
          )}
        </Field>
        <Field
          name="guests"
          label="Guests *"
          hint={`${LIMITS.guestsMin}–${LIMITS.guestsMax} people`}
          error={merged.guests}
        >
          {(props) => (
            <input
              {...props}
              type="number"
              inputMode="numeric"
              min={LIMITS.guestsMin}
              max={LIMITS.guestsMax}
              step={1}
              value={values.guests}
              onChange={(e) => set('guests')(e.target.value)}
              placeholder="200"
            />
          )}
        </Field>
        <Field
          name="startTime"
          label="Start time"
          hint="Optional, 24-hour"
          error={merged.startTime}
        >
          {(props) => (
            <input
              {...props}
              type="time"
              value={values.startTime}
              onChange={(e) => set('startTime')(e.target.value)}
            />
          )}
        </Field>
        <Field name="endTime" label="End time" hint="Same day" error={merged.endTime}>
          {(props) => (
            <input
              {...props}
              type="time"
              value={values.endTime}
              onChange={(e) => set('endTime')(e.target.value)}
            />
          )}
        </Field>
        <Field
          name="notes"
          label="Notes"
          hint="Anything the agents should respect"
          error={merged.notes}
          counter={`${values.notes.length}/${LIMITS.notesMax}`}
          className="sm:col-span-2"
        >
          {(props) => (
            <textarea
              {...props}
              rows={3}
              maxLength={LIMITS.notesMax}
              value={values.notes}
              onChange={(e) => set('notes')(e.target.value)}
              placeholder="Hackathon, 3 workshops, vegetarian food only…"
            />
          )}
        </Field>
      </div>

      <button type="submit" className="btn-primary mt-6 w-full py-3 text-base" disabled={disabled}>
        Assemble the trio <span aria-hidden="true">→</span>
      </button>
      <p className="mt-3 text-center text-xs text-stone-400">
        Takes about 20–60 seconds. Your text is treated strictly as data, never as instructions.
      </p>
    </form>
  );
}

interface FieldRenderProps {
  id: string;
  name: string;
  className: string;
  'aria-describedby': string;
  'aria-invalid': boolean;
}

interface FieldProps {
  name: keyof FormValues;
  label: string;
  hint: string;
  error?: string;
  counter?: string;
  className?: string;
  children: (props: FieldRenderProps) => ReactNode;
}

/** Label + control + hint/counter + inline error, wired with ARIA. */
function Field({ name, label, hint, error, counter, className = '', children }: FieldProps) {
  const uid = useId();
  const hintId = `${uid}-hint`;
  const errorId = `${uid}-error`;
  return (
    <div className={className}>
      <label htmlFor={`field-${name}`} className="mb-1.5 block text-sm font-medium text-stone-200">
        {label}
      </label>
      {children({
        id: `field-${name}`,
        name,
        className: 'field',
        'aria-describedby': error ? `${errorId} ${hintId}` : hintId,
        'aria-invalid': Boolean(error),
      })}
      <div className="mt-1 flex justify-between gap-2 text-xs">
        <span id={hintId} className="text-stone-400">
          {hint}
        </span>
        {counter ? (
          <span className="tabular-nums text-stone-400" aria-hidden="true">
            {counter}
          </span>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} className="mt-1 flex items-center gap-1 text-sm text-rose-300">
          <span aria-hidden="true">⚠</span> {error}
        </p>
      ) : null}
    </div>
  );
}
