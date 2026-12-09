/*
 * How might we let organisers say what THEY want, not follow a template?
 * → Any change in their own words ("move lunch to 1:30", "add a DJ for ₹8,000",
 *   "add a task to book a photographer"). Workhorse rewrites only the sections
 *   it touches, then Devil's Advocate's code checks run again on the result.
 */
import { useState, type FormEvent } from 'react';
import { ApiError, editPlanRequest } from '../../lib/api';
import { SECTION_LABEL } from '../../lib/format';
import type { EditResult, PlanResult } from '../../types';

const EXAMPLES = [
  'Move lunch to 1:30 pm',
  'Add a DJ from 7 to 9 pm for ₹8,000',
  'Add a task to book a photographer',
];
const MAX = 300;

type Status = { tone: 'ok' | 'error'; lines: string[] } | null;

function toPatch({ schedule, budget, checklist, checks, verified, readiness }: EditResult) {
  return { schedule, budget, checklist, checks, verified, readiness };
}

function summarise(result: EditResult): Status {
  const lines = result.changes.map((c) => `${SECTION_LABEL[c.section]}: ${c.changes}`);
  const verdict = result.verified
    ? '✓ All 5 code checks still pass.'
    : '⚠ A check now fails: see the checks on the left.';
  return { tone: result.verified ? 'ok' : 'error', lines: [...lines, verdict] };
}

function EditStatus({ status }: { status: Status }) {
  return (
    <div role="status" aria-live="polite">
      {status ? (
        <ul
          className={`space-y-1 rounded-lg border p-2 text-xs ${status.tone === 'ok' ? 'border-emerald-400/30 text-emerald-200' : 'border-rose-400/40 text-rose-200'}`}
        >
          {status.lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Examples({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" aria-label="Example changes">
      {EXAMPLES.map((x) => (
        <button
          key={x}
          type="button"
          className="rounded-full border border-stone-700 px-2.5 py-1 text-xs text-stone-300 hover:text-stone-100"
          onClick={() => onPick(x)}
        >
          {x}
        </button>
      ))}
    </div>
  );
}

interface EditPanelProps {
  plan: PlanResult;
  onEdited: (patch: Partial<PlanResult>) => void;
}

/** "Change anything": a free-text edit box for the finished plan. */
export function EditPanel({ plan, onEdited }: EditPanelProps) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const request = text.trim();
    if (request.length < 3 || busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const result = await editPlanRequest(plan, request);
      onEdited(toPatch(result));
      setStatus(summarise(result));
      setText('');
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Could not apply that change.';
      setStatus({ tone: 'error', lines: [message] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void submit(e)}
      className="panel space-y-2 p-4"
      aria-labelledby="edit-title"
    >
      <h3 id="edit-title" className="text-sm font-semibold">
        Change anything, in your own words
      </h3>
      <label htmlFor="edit-request" className="sr-only">
        What should change?
      </label>
      <textarea
        id="edit-request"
        rows={2}
        maxLength={MAX}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="e.g. Move the prize ceremony to 5 pm and add a ₹5,000 photo booth"
        className="field py-2 text-sm"
        aria-describedby="edit-hint"
      />
      <Examples onPick={setText} />
      <button
        type="submit"
        className="btn-primary min-h-11 w-full"
        disabled={busy || text.trim().length < 3}
      >
        {busy ? 'Workhorse is editing… checks re-run next' : 'Apply the change'}
      </button>
      <p id="edit-hint" className="text-[11px] text-stone-400">
        Workhorse rewrites only what you mention; every code check runs again, so an edit can’t
        silently overspend or clash.
      </p>
      <EditStatus status={status} />
    </form>
  );
}
