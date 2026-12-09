import { useCallback, useEffect, useRef, useState } from 'react';
import { deletePlan, listPlans, type SavedPlan } from '../lib/plans';
import { formatDate } from '../lib/format';
import type { PlanResult } from '../types';

interface SavedPlansDialogProps {
  open: boolean;
  onClose: () => void;
  onOpenPlan: (plan: PlanResult) => void;
}

/**
 * "My plans": plans saved on this device (localStorage), in a native
 * <dialog> (built-in focus trap, Esc to close, focus returns to the opener).
 */
export function SavedPlansDialog({ open, onClose, onOpenPlan }: SavedPlansDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [plans, setPlans] = useState<SavedPlan[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setPlans(await listPlans());
    } catch {
      setError('Could not load your plans. Please try again.');
    }
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      void load();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, load]);

  const remove = async (id: string) => {
    try {
      await deletePlan(id);
      setPlans((prev) => prev?.filter((p) => p.id !== id) ?? null);
    } catch {
      setError('Could not delete that plan.');
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="plans-title"
      className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-2xl border border-stone-700 bg-stone-900 p-0 text-stone-100 shadow-2xl backdrop:bg-black/70"
    >
      <div className="flex items-center justify-between border-b border-stone-800 px-5 py-4">
        <h2 id="plans-title" className="text-lg font-semibold">
          My saved plans
        </h2>
        <button
          type="button"
          className="btn-ghost px-3 py-1.5"
          onClick={onClose}
          aria-label="Close saved plans"
        >
          ✕
        </button>
      </div>
      <div className="max-h-[60vh] overflow-y-auto p-5">
        <PlanList
          plans={plans}
          error={error}
          onOpen={(plan) => {
            onOpenPlan(plan);
            onClose();
          }}
          onDelete={(id) => void remove(id)}
        />
      </div>
    </dialog>
  );
}

interface PlanListProps {
  plans: SavedPlan[] | null;
  error: string | null;
  onOpen: (plan: SavedPlan['plan']) => void;
  onDelete: (id: string) => void;
}

/** The dialog body: error, loading skeleton, empty state or the list. */
function PlanList({ plans, error, onOpen, onDelete }: PlanListProps) {
  if (error) {
    return (
      <p role="alert" className="text-rose-300">
        {error}
      </p>
    );
  }
  if (plans === null) {
    return (
      <div className="space-y-2" aria-label="Loading plans">
        <div className="skeleton h-14 w-full" />
        <div className="skeleton h-14 w-full" />
      </div>
    );
  }
  if (plans.length === 0) {
    return (
      <p className="text-center text-stone-400">No saved plans yet. Make one and press Save.</p>
    );
  }
  return (
    <ul className="space-y-2">
      {plans.map((p) => (
        <li key={p.id} className="flex items-center gap-3 rounded-xl border border-stone-800 p-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{p.eventType}</p>
            <p className="text-xs text-stone-400">
              {p.date ? formatDate(p.date) : ''} · {p.verified ? '✓ Verified' : '⚠ Needs attention'}
            </p>
          </div>
          <button type="button" className="btn-primary px-3 py-1.5" onClick={() => onOpen(p.plan)}>
            Open
          </button>
          <button
            type="button"
            className="btn-ghost px-3 py-1.5"
            onClick={() => onDelete(p.id)}
            aria-label={`Delete plan ${p.eventType}`}
          >
            Delete
          </button>
        </li>
      ))}
    </ul>
  );
}
