/*
 * How might we prove the trio responds to context, not templates?
 * → "What if…?" sliders for budget and guests. Re-planning runs the whole
 *   trio again on the new brief and then shows exactly what changed.
 */
import { useState } from 'react';
import { formatINR } from '../../lib/format';
import { scaleBy } from '../../lib/planDiff';
import type { EventInput } from '../../types';

interface SliderProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  result: string;
}

function Slider({ id, label, value, min, max, onChange, result }: SliderProps) {
  return (
    <div>
      <div className="flex justify-between text-sm">
        <label htmlFor={id} className="text-stone-300">
          {label}
        </label>
        <output htmlFor={id} className="tabular-nums text-stone-100">
          {value > 0 ? '+' : ''}
          {value}% → {result}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full accent-amber-400"
      />
    </div>
  );
}

/** Budget and guest-count sliders → re-plan with the full trio. */
export function WhatIfPanel({
  input,
  onReplan,
}: {
  input: EventInput;
  onReplan: (input: EventInput) => void;
}) {
  const [budgetPct, setBudgetPct] = useState(0);
  const [guestPct, setGuestPct] = useState(0);
  const budget = scaleBy(input.budget, budgetPct, 100);
  const guests = Math.min(5000, scaleBy(input.guests, guestPct));
  const changed = budgetPct !== 0 || guestPct !== 0;
  return (
    <details className="panel no-print group p-3">
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold">
        What if…? Re-plan with new numbers
        <span
          aria-hidden="true"
          className="text-stone-400 transition-transform group-open:rotate-90"
        >
          ›
        </span>
      </summary>
      <div className="mt-3 space-y-3">
        <Slider
          id="whatif-budget"
          label="Budget"
          value={budgetPct}
          min={-30}
          max={30}
          onChange={setBudgetPct}
          result={formatINR(budget)}
        />
        <Slider
          id="whatif-guests"
          label="Guests"
          value={guestPct}
          min={-30}
          max={50}
          onChange={setGuestPct}
          result={String(guests)}
        />
        <button
          type="button"
          className="btn-primary min-h-11 w-full"
          disabled={!changed}
          onClick={() => onReplan({ ...input, budget, guests })}
        >
          Re-plan with the trio
        </button>
        <p className="text-[11px] text-stone-400">
          All three agents run again on the new brief, then you see what changed.
        </p>
      </div>
    </details>
  );
}
