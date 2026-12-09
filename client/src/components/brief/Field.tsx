import { useId, type ReactNode } from 'react';
import type { BriefField } from '../../types';

export interface FieldRenderProps {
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
export function Field({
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
