/*
 * How might we show the value of the critic?
 * → An audit trail of "caught → fixed" cards: what Devil's Advocate found,
 *   whether code or AI found it, which round, and exactly how it was fixed.
 */
import { SECTION_LABEL } from '../lib/format';
import type { AuditEntry } from '../types';

const STATUS: Record<AuditEntry['status'], { label: string; cls: string }> = {
  fixed: { label: '✓ Fixed', cls: 'border-emerald-400/50 text-emerald-300' },
  unresolved: { label: '✕ Unresolved', cls: 'border-rose-400/60 text-rose-300' },
  noted: { label: '• Noted', cls: 'border-stone-600 text-stone-300' },
};

const OTHER_SECTIONS: Record<string, string> = { graph: 'Task graph', general: 'General' };

const sectionName = (section: AuditEntry['section']) =>
  OTHER_SECTIONS[section] ?? SECTION_LABEL[section as keyof typeof SECTION_LABEL];

/** Issues caught by Devil's Advocate and how each was resolved. */
export function AuditTrail({ entries, rounds }: { entries: AuditEntry[]; rounds: number }) {
  const fixed = entries.filter((e) => e.status === 'fixed').length;
  return (
    <div>
      <p className="mb-4 text-sm text-stone-300">
        <span className="font-semibold text-stone-100">
          {entries.length} issue{entries.length === 1 ? '' : 's'} caught
        </span>{' '}
        · {fixed} fixed in {rounds} revision round{rounds === 1 ? '' : 's'}
      </p>
      {entries.length === 0 ? (
        <p className="rounded-xl border border-stone-800 p-6 text-center text-stone-400">
          Devil&apos;s Advocate found nothing to send back. The first draft passed every check.
        </p>
      ) : (
        <ol className="space-y-3">
          {entries.map((entry, i) => (
            <li
              key={`${entry.code}-${i}`}
              className="rounded-xl border border-stone-800 bg-stone-950/40 p-4"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`rounded-full border px-2 py-0.5 font-medium ${STATUS[entry.status].cls}`}
                >
                  {STATUS[entry.status].label}
                </span>
                <span className="rounded-full bg-stone-800 px-2 py-0.5 text-stone-300">
                  {entry.source === 'validator' ? 'Code validator' : 'AI review'}
                </span>
                <span className="text-stone-400">
                  Round {entry.round} · {sectionName(entry.section)}
                </span>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-rose-300">
                    Caught
                  </p>
                  <p className="mt-1 text-sm text-stone-200">{entry.issue}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    {entry.status === 'fixed' ? 'Fixed' : 'Outcome'}
                  </p>
                  <p className="mt-1 text-sm text-stone-200">
                    {entry.fix ??
                      (entry.status === 'unresolved'
                        ? 'Still open after the revision limit: review this before the event.'
                        : 'Kept as an advisory note.')}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
