/*
 * How might we make starting a plan effortless but safe?
 * → The brief is an event "ticket" the concierge fills from conversation;
 *   every field stays editable, limits mirror the server's zod schema, and
 *   the trio can only be assembled once the brief is valid.
 */
import { useId, type FormEvent, type ReactNode } from 'react';
import {
  describeField,
  endOfDay,
  FIELD_LABEL,
  filledRequired,
  REQUIRED_FIELDS,
} from '../lib/brief';
import { LIMITS, validateForm, type FieldErrors, type FormValues } from '../lib/example';
import { formatDate, todayIst } from '../lib/format';
import type { BriefField, EventInput } from '../types';

const PLACEHOLDER = 'Tell the concierge or type here';

interface BriefCardProps {
  values: FormValues;
  onChange: (values: FormValues) => void;
  onSubmit: (input: EventInput) => void;
  onRecorded: () => void;
  serverErrors?: Record<string, string[]>;
  disabled?: boolean;
  flash: { fields: BriefField[]; key: number };
}

/** The event brief: ticket summary, completeness ring, editable fields and the start button. */
export function BriefCard({
  values,
  onChange,
  onSubmit,
  onRecorded,
  serverErrors,
  disabled,
  flash,
}: BriefCardProps) {
  const today = todayIst();
  const validation = validateForm(values, today);
  // Show format errors for fields the user (or concierge) has filled; empty
  // required fields are listed under the button instead of shouting in red.
  const errors: FieldErrors = {};
  for (const [field, message] of Object.entries(validation.errors) as [BriefField, string][]) {
    if (values[field].trim() !== '') errors[field] = message;
  }
  for (const [field, messages] of Object.entries(serverErrors ?? {})) {
    if (messages[0] && field in values && !errors[field as BriefField]) {
      errors[field as BriefField] = messages[0];
    }
  }
  const missing = REQUIRED_FIELDS.filter((f) => values[f].trim() === '');
  const complete = filledRequired(values).filter((f) => !validation.errors[f]).length;
  const valid = Boolean(validation.input);

  const set = (field: BriefField) => (value: string) => onChange({ ...values, [field]: value });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (validation.input && !disabled) onSubmit(validation.input);
  };

  const flashKey = (field: BriefField) =>
    flash.fields.includes(field) ? `${field}-${flash.key}` : undefined;

  const chips: { label: string; value: string; field: BriefField }[] = [
    { field: 'date', label: 'Date', value: values.date ? formatDate(values.date) : '' },
    {
      field: 'guests',
      label: 'Guests',
      value: values.guests ? describeField('guests', values) : '',
    },
    {
      field: 'budget',
      label: 'Budget',
      value: values.budget ? describeField('budget', values) : '',
    },
    { field: 'city', label: 'City', value: values.city.trim() },
    {
      field: 'startTime',
      label: 'Time',
      value:
        values.startTime || values.endTime
          ? `${values.startTime || '…'}–${values.endTime || '…'}`
          : '',
    },
  ];

  return (
    <form onSubmit={handleSubmit} noValidate aria-labelledby="brief-title" className="space-y-4">
      {/* Ticket stub: the brief at a glance. */}
      <div className="relative overflow-hidden rounded-2xl border border-amber-400/25 bg-linear-to-br from-amber-400/12 via-stone-900/80 to-stone-900/80 p-4">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-amber-300/90 uppercase">
              Event brief · admit the trio
            </p>
            <h2
              id="brief-title"
              className={`mt-1 truncate text-2xl font-bold tracking-tight ${values.eventType.trim() ? 'text-stone-50' : 'text-stone-400'}`}
            >
              {values.eventType.trim() || 'Your event'}
            </h2>
            <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Brief summary">
              {chips.map((chip) => (
                <li
                  key={chip.field}
                  className={`relative rounded-full border px-2.5 py-0.5 text-xs tabular-nums ${chip.value ? 'border-stone-600 bg-stone-950/40 text-stone-100' : 'border-dashed border-stone-600 text-stone-400'}`}
                >
                  {flashKey(chip.field) ? (
                    <span
                      key={flashKey(chip.field)}
                      className="field-flash pointer-events-none absolute inset-0 rounded-full"
                      aria-hidden="true"
                    />
                  ) : null}
                  {chip.value || chip.label}
                </li>
              ))}
            </ul>
          </div>
          <CompletenessRing done={complete} total={REQUIRED_FIELDS.length} />
        </div>
        <div
          className="pointer-events-none absolute inset-x-4 bottom-0 border-t border-dashed border-amber-400/20"
          aria-hidden="true"
        />
      </div>

      <div className="grid gap-x-3 gap-y-3 sm:grid-cols-2">
        <Field
          name="eventType"
          label="Event type *"
          hint={`${values.eventType.length}/${LIMITS.eventTypeMax}`}
          error={errors.eventType}
          empty={!values.eventType}
          flashKey={flashKey('eventType')}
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
              placeholder={PLACEHOLDER}
            />
          )}
        </Field>
        <Field
          name="date"
          label="Date *"
          hint="Today or later"
          error={errors.date}
          empty={!values.date}
          flashKey={flashKey('date')}
        >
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
        <Field
          name="city"
          label="City"
          hint="Local pricing"
          error={errors.city}
          empty={!values.city}
          flashKey={flashKey('city')}
        >
          {(props) => (
            <input
              {...props}
              type="text"
              maxLength={LIMITS.cityMax}
              value={values.city}
              onChange={(e) => set('city')(e.target.value)}
              autoComplete="address-level2"
              placeholder={PLACEHOLDER}
            />
          )}
        </Field>
        <Field
          name="budget"
          label="Budget (₹) *"
          hint="Total, in rupees"
          error={errors.budget}
          empty={!values.budget}
          flashKey={flashKey('budget')}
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
              placeholder={PLACEHOLDER}
            />
          )}
        </Field>
        <Field
          name="guests"
          label="Guests *"
          hint={`${LIMITS.guestsMin}–${LIMITS.guestsMax}`}
          error={errors.guests}
          empty={!values.guests}
          flashKey={flashKey('guests')}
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
              placeholder={PLACEHOLDER}
            />
          )}
        </Field>
        <Field
          name="startTime"
          label="Start time"
          hint="24-hour"
          error={errors.startTime}
          empty={!values.startTime}
          flashKey={flashKey('startTime')}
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
        <Field
          name="endTime"
          label="End time"
          hint="Same day"
          error={errors.endTime}
          empty={!values.endTime}
          flashKey={flashKey('endTime')}
        >
          {(props) => (
            <input
              {...props}
              type="time"
              value={values.endTime}
              onChange={(e) => set('endTime')(endOfDay(e.target.value))}
            />
          )}
        </Field>
        <Field
          name="notes"
          label="Notes"
          hint={`${values.notes.length}/${LIMITS.notesMax}`}
          error={errors.notes}
          empty={!values.notes}
          flashKey={flashKey('notes')}
          className="sm:col-span-2"
        >
          {(props) => (
            <textarea
              {...props}
              rows={2}
              maxLength={LIMITS.notesMax}
              value={values.notes}
              onChange={(e) => set('notes')(e.target.value)}
              placeholder="Hackathon, 3 workshops, vegetarian food only…"
            />
          )}
        </Field>
      </div>

      <div className="space-y-2">
        <button
          type="submit"
          className="btn-primary sheen min-h-12 w-full text-base"
          disabled={disabled || !valid}
          aria-describedby="brief-status"
        >
          Assemble the trio <span aria-hidden="true">→</span>
        </button>
        <p id="brief-status" className="text-center text-xs text-stone-400" aria-live="polite">
          {missing.length > 0
            ? `Still needed: ${missing.map((f) => FIELD_LABEL[f].toLowerCase()).join(', ')}.`
            : valid
              ? 'Ready. A live run takes about 20–60 seconds; your text is treated as data, never as instructions.'
              : 'Fix the highlighted field to continue.'}
        </p>
        <button
          type="button"
          className="btn-ghost min-h-11 w-full"
          onClick={onRecorded}
          disabled={disabled}
        >
          <span aria-hidden="true">▶</span> Try the recorded example (instant)
        </button>
      </div>
    </form>
  );
}

/** Ring showing how many required fields are complete. */
function CompletenessRing({ done, total }: { done: number; total: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const full = done === total;
  return (
    <div className="relative grid h-16 w-16 shrink-0 place-items-center">
      <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="28" cy="28" r={r} fill="none" stroke="#292524" strokeWidth="5" />
        <circle
          cx="28"
          cy="28"
          r={r}
          fill="none"
          stroke={full ? '#34d399' : '#f59e0b'}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - done / total)}
          className="transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <span
        className={`text-sm font-bold tabular-nums ${full ? 'text-emerald-300' : 'text-stone-100'}`}
      >
        {done}/{total}
      </span>
      <span className="sr-only">required fields complete</span>
    </div>
  );
}

interface FieldRenderProps {
  id: string;
  name: string;
  className: string;
  'aria-describedby'?: string;
  'aria-invalid': boolean;
}

interface FieldProps {
  name: BriefField;
  label: string;
  hint: string;
  error?: string;
  empty: boolean;
  flashKey?: string;
  className?: string;
  children: (props: FieldRenderProps) => ReactNode;
}

/** Label + control + hint + inline error, wired with ARIA, with an optional glow flash. */
function Field({
  name,
  label,
  hint,
  error,
  empty,
  flashKey,
  className = '',
  children,
}: FieldProps) {
  const uid = useId();
  const hintId = `${uid}-hint`;
  const errorId = `${uid}-error`;
  return (
    <div className={className}>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label htmlFor={`field-${name}`} className="text-xs font-medium text-stone-200">
          {label}
        </label>
        <span id={hintId} className="text-[11px] tabular-nums text-stone-400">
          {hint}
        </span>
      </div>
      <div className="relative">
        {children({
          id: `field-${name}`,
          name,
          className: `field py-2 ${empty ? 'border-dashed' : ''}`,
          'aria-describedby': error ? `${errorId} ${hintId}` : hintId,
          'aria-invalid': Boolean(error),
        })}
        {flashKey ? (
          <span
            key={flashKey}
            className="field-flash pointer-events-none absolute inset-0 rounded-xl"
            aria-hidden="true"
          />
        ) : null}
      </div>
      {error ? (
        <p id={errorId} className="mt-1 flex items-center gap-1 text-xs text-rose-300">
          <span aria-hidden="true">⚠</span> {error}
        </p>
      ) : null}
    </div>
  );
}
