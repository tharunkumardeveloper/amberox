import { describeField } from '../../lib/brief';
import type { FormValues } from '../../lib/example';
import { formatDate } from '../../lib/format';
import type { BriefField } from '../../types';

/** "12 Dec" or "12 Dec – 14 Dec" for a multi-day event. */
function dateRange(date: string, endDate: string): string {
  if (!date) return '';
  return endDate && endDate !== date
    ? `${formatDate(date)} – ${formatDate(endDate)}`
    : formatDate(date);
}

/** Summary chips for the ticket stub (empty chips show the field name). */
function briefChips(values: FormValues): { label: string; value: string; field: BriefField }[] {
  const time =
    values.startTime || values.endTime ? `${values.startTime || '…'}–${values.endTime || '…'}` : '';
  return [
    { field: 'date', label: 'Date', value: dateRange(values.date, values.endDate) },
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
    { field: 'startTime', label: 'Time', value: time },
  ];
}

/** Ring showing how many required fields are complete. */
function CompletenessRing({ done, total }: { done: number; total: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const full = done === total;
  return (
    <div className="relative grid h-14 w-14 shrink-0 place-items-center">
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

interface BriefTicketProps {
  values: FormValues;
  complete: number;
  total: number;
  flashKey: (field: BriefField) => string | undefined;
}

/** Ticket stub: the brief at a glance, filled live by the concierge. */
export function BriefTicket({ values, complete, total, flashKey }: BriefTicketProps) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-amber-400/25 bg-linear-to-br from-amber-400/12 via-stone-900/80 to-stone-900/80 px-4 py-3">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold tracking-[0.2em] text-amber-300/90 uppercase">
            Event brief · admit the trio
          </p>
          <h2
            id="brief-title"
            className={`mt-0.5 truncate text-xl font-bold tracking-tight ${values.eventType.trim() ? 'text-stone-50' : 'text-stone-400'}`}
          >
            {values.eventType.trim() || 'Your event'}
          </h2>
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Brief summary">
            {briefChips(values).map((chip) => (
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
        <CompletenessRing done={complete} total={total} />
      </div>
    </div>
  );
}
