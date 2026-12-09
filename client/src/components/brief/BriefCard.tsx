/*
 * How might we make starting a plan effortless but safe?
 * → The brief is an event "ticket" the concierge fills from conversation;
 *   every field stays editable, limits mirror the server's zod schema, and
 *   the trio can only be assembled once the brief is valid.
 */
import type { FormEvent, ReactNode } from 'react';
import { BriefTicket } from './BriefTicket';
import { Field, type FieldRenderProps } from './Field';
import {
  endOfDay,
  FIELD_LABEL,
  filledRequired,
  REQUIRED_FIELDS,
  visibleErrors,
} from '../../lib/brief';
import { LIMITS, validateForm, type FormValues } from '../../lib/example';
import { todayIst } from '../../lib/format';
import type { BriefField, EventInput } from '../../types';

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

type Control = (props: FieldRenderProps, value: string, set: (value: string) => void) => ReactNode;

const text =
  (max: number, autoComplete: string): Control =>
  (props, value, set) => (
    <input
      {...props}
      type="text"
      maxLength={max}
      value={value}
      onChange={(e) => set(e.target.value)}
      autoComplete={autoComplete}
      placeholder={PLACEHOLDER}
    />
  );
const number =
  (example: string, min: number, max?: number): Control =>
  (props, value, set) => (
    <input
      {...props}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      step={1}
      value={value}
      onChange={(e) => set(e.target.value)}
      placeholder={example}
    />
  );
const time =
  (normalise: (v: string) => string = (v) => v): Control =>
  (props, value, set) => (
    <input {...props} type="time" value={value} onChange={(e) => set(normalise(e.target.value))} />
  );

/** The form's fields, in layout order (3 columns on wide screens). */
const FIELDS: {
  name: BriefField;
  label: string;
  hint: (v: FormValues) => string;
  span?: string;
  control: Control;
}[] = [
  {
    name: 'eventType',
    label: 'Event type *',
    hint: (v) => `${v.eventType.length}/${LIMITS.eventTypeMax}`,
    span: 'sm:col-span-2',
    control: text(LIMITS.eventTypeMax, 'off'),
  },
  {
    name: 'date',
    label: 'Date *',
    hint: () => 'Today or later',
    control: (props, value, set) => (
      <input
        {...props}
        type="date"
        min={todayIst()}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    ),
  },
  {
    name: 'budget',
    label: 'Budget (₹) *',
    hint: () => 'Total, in rupees',
    control: number('e.g. 50000', 1),
  },
  {
    name: 'guests',
    label: 'Guests *',
    hint: () => `${LIMITS.guestsMin}–${LIMITS.guestsMax}`,
    control: number('e.g. 200', LIMITS.guestsMin, LIMITS.guestsMax),
  },
  {
    name: 'city',
    label: 'City',
    hint: () => 'Local pricing',
    control: text(LIMITS.cityMax, 'address-level2'),
  },
  { name: 'startTime', label: 'Start time', hint: () => '24-hour', control: time() },
  { name: 'endTime', label: 'End time', hint: () => 'Same day', control: time(endOfDay) },
  {
    name: 'notes',
    label: 'Notes',
    hint: (v) => `${v.notes.length}/${LIMITS.notesMax}`,
    span: 'sm:col-span-2 lg:col-span-1',
    control: (props, value, set) => (
      <textarea
        {...props}
        rows={1}
        maxLength={LIMITS.notesMax}
        value={value}
        onChange={(e) => set(e.target.value)}
        placeholder="Hackathon, veg food only…"
      />
    ),
  },
];

function statusText(missing: BriefField[], valid: boolean): string {
  if (missing.length > 0)
    return `Still needed: ${missing.map((f) => FIELD_LABEL[f].toLowerCase()).join(', ')}.`;
  return valid
    ? 'Ready. A live run takes about 20–60 seconds; your text is treated as data, never as instructions.'
    : 'Fix the highlighted field to continue.';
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
  const validation = validateForm(values, todayIst());
  const errors = visibleErrors(values, validation.errors, serverErrors);
  const missing = REQUIRED_FIELDS.filter((f) => values[f].trim() === '');
  const complete = filledRequired(values).filter((f) => !validation.errors[f]).length;
  const valid = Boolean(validation.input);
  const flashKey = (field: BriefField) =>
    flash.fields.includes(field) ? `${field}-${flash.key}` : undefined;
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (validation.input && !disabled) onSubmit(validation.input);
  };

  return (
    <form onSubmit={handleSubmit} noValidate aria-labelledby="brief-title" className="space-y-3">
      <BriefTicket
        values={values}
        complete={complete}
        total={REQUIRED_FIELDS.length}
        flashKey={flashKey}
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FIELDS.map((f) => (
          <Field
            key={f.name}
            name={f.name}
            label={f.label}
            hint={f.hint(values)}
            error={errors[f.name]}
            empty={!values[f.name]}
            flashKey={flashKey(f.name)}
            className={f.span}
          >
            {(props) =>
              f.control(props, values[f.name], (value) => onChange({ ...values, [f.name]: value }))
            }
          </Field>
        ))}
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
          {statusText(missing, valid)}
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
