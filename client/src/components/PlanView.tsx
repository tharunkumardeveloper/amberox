/*
 * How might we make the final plan ready to use, not just ready to read?
 * → A verified summary up top, the plan in four focused tabs, and one-click
 *   actions: copy, print/PDF, calendar (.ics), save and email.
 */
import { useRef, useState, type KeyboardEvent } from 'react';
import { AuditTrail } from './AuditTrail';
import { BudgetTab } from './BudgetTab';
import { ChecklistTab } from './ChecklistTab';
import { ChecksStrip } from './ChecksStrip';
import { RisksPanel } from './RisksPanel';
import { ScheduleTab } from './ScheduleTab';
import { VerifiedBadge } from './VerifiedBadge';
import { allocatedTotal } from '../lib/budget';
import { dueLabel, formatDate, formatDuration, formatINR } from '../lib/format';
import { downloadIcs } from '../lib/ics';
import { planToText } from '../lib/planText';
import type { PlanResult } from '../types';

type TabId = 'schedule' | 'budget' | 'checklist' | 'audit';

const TABS: { id: TabId; label: string }[] = [
  { id: 'schedule', label: 'Schedule' },
  { id: 'budget', label: 'Budget' },
  { id: 'checklist', label: 'Checklist' },
  { id: 'audit', label: 'Audit trail' },
];

interface PlanViewProps {
  plan: PlanResult;
  cached: boolean;
  canSave: boolean;
  emailEnabled: boolean;
  onSave: () => Promise<string>;
  onEmail: (email: string) => Promise<string>;
  onNewPlan: () => void;
}

/** The finished, checked plan with tabs and actions. */
export function PlanView({
  plan,
  cached,
  canSave,
  emailEnabled,
  onSave,
  onEmail,
  onNewPlan,
}: PlanViewProps) {
  const [tab, setTab] = useState<TabId>('schedule');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState<'save' | 'email' | null>(null);
  const [email, setEmail] = useState('');
  const [showEmail, setShowEmail] = useState(false);
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({
    schedule: null,
    budget: null,
    checklist: null,
    audit: null,
  });

  const { input } = plan;
  const allocated = allocatedTotal(plan.budget);
  const fixed = plan.audit.filter((a) => a.status === 'fixed').length;
  const planKey = `${input.eventType}|${input.date}|${plan.generatedAt}`;

  const say = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((current) => (current === message ? '' : current)), 4000);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(planToText(plan));
      say('Plan copied to clipboard.');
    } catch {
      say('Copy failed: your browser blocked clipboard access.');
    }
  };

  const save = async () => {
    setBusy('save');
    say(await onSave());
    setBusy(null);
  };

  const sendEmail = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      say('Enter a valid email address.');
      return;
    }
    setBusy('email');
    say(await onEmail(email));
    setBusy(null);
  };

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const keys: Record<string, number> = {
      ArrowRight: (index + 1) % TABS.length,
      ArrowLeft: (index - 1 + TABS.length) % TABS.length,
      Home: 0,
      End: TABS.length - 1,
    };
    const next = keys[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setTab(TABS[next].id);
    tabRefs.current[TABS[next].id]?.focus();
  };

  const stats = [
    { label: 'Total budget', value: formatINR(input.budget) },
    { label: 'Allocated', value: formatINR(allocated), warn: allocated > input.budget },
    { label: 'Per guest', value: formatINR(allocated / Math.max(1, input.guests)) },
    { label: 'Issues caught / fixed', value: `${plan.audit.length} / ${fixed}` },
    { label: 'Revision rounds', value: String(plan.rounds) },
    { label: 'Planned in', value: formatDuration(plan.durationMs) },
  ];

  return (
    <section aria-labelledby="plan-title" className="mt-8">
      <div className="card p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm text-stone-400">
              {formatDate(input.date)} · {input.guests} guests
              {input.city ? ` · ${input.city}` : ''}
              {input.startTime && input.endTime ? ` · ${input.startTime}–${input.endTime}` : ''}
            </p>
            <h2 id="plan-title" className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              {input.eventType}
            </h2>
            <p className="mt-2 max-w-3xl text-stone-300">{plan.summary}</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <VerifiedBadge verified={plan.verified} />
            {cached ? (
              <span className="rounded-full border border-stone-700 px-2.5 py-0.5 text-xs text-stone-300">
                ⚡ Instant replay from cache
              </span>
            ) : null}
          </div>
        </div>

        <div className="mt-5">
          <ChecksStrip checks={plan.checks} />
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {stats.map((s) => (
            <div key={s.label} className="rounded-xl border border-stone-800 bg-stone-950/50 p-3">
              <dt className="text-xs text-stone-400">{s.label}</dt>
              <dd
                className={`mt-1 text-lg font-semibold tabular-nums ${s.warn ? 'text-rose-300' : 'text-stone-100'}`}
              >
                {s.value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="no-print mt-6 flex flex-wrap gap-2" aria-label="Plan actions" role="group">
          <button type="button" className="btn-ghost" onClick={() => void copy()}>
            Copy plan
          </button>
          <button type="button" className="btn-ghost" onClick={() => window.print()}>
            Print / Save PDF
          </button>
          <button type="button" className="btn-ghost" onClick={() => downloadIcs(plan)}>
            Download .ics
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => void save()}
            disabled={!canSave || busy === 'save'}
            title={canSave ? 'Save to your account' : 'Saving not configured'}
          >
            {busy === 'save' ? 'Saving…' : 'Save plan'}
          </button>
          {emailEnabled ? (
            <button
              type="button"
              className="btn-ghost"
              aria-expanded={showEmail}
              aria-controls="email-form"
              onClick={() => setShowEmail((v) => !v)}
            >
              Email me this plan
            </button>
          ) : null}
          <button type="button" className="btn-primary sm:ml-auto" onClick={onNewPlan}>
            Plan another event
          </button>
        </div>

        {emailEnabled && showEmail ? (
          <form
            id="email-form"
            className="no-print mt-3 flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void sendEmail();
            }}
          >
            <div className="min-w-[14rem] flex-1">
              <label htmlFor="email-to" className="mb-1 block text-sm text-stone-300">
                Send the plan and a calendar invite to
              </label>
              <input
                id="email-to"
                type="email"
                className="field"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="you@example.com"
                required
              />
            </div>
            <button type="submit" className="btn-primary" disabled={busy === 'email'}>
              {busy === 'email' ? 'Sending…' : 'Send'}
            </button>
          </form>
        ) : null}

        <p
          className="no-print mt-3 min-h-5 text-sm text-amber-300"
          role="status"
          aria-live="polite"
        >
          {toast}
        </p>
      </div>

      <div className="card no-print mt-4 p-2 sm:p-3">
        <div role="tablist" aria-label="Plan sections" className="flex gap-1 overflow-x-auto p-1">
          {TABS.map((t, i) => {
            const selected = tab === t.id;
            const count =
              t.id === 'schedule'
                ? plan.schedule.length
                : t.id === 'budget'
                  ? plan.budget.length
                  : t.id === 'checklist'
                    ? plan.checklist.length
                    : plan.audit.length;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  tabRefs.current[t.id] = el;
                }}
                id={`tab-${t.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`panel-${t.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setTab(t.id)}
                onKeyDown={(e) => onTabKey(e, i)}
                className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                  selected
                    ? 'bg-amber-400 text-stone-950'
                    : 'text-stone-300 hover:bg-stone-800 hover:text-stone-100'
                }`}
              >
                {t.label}
                <span
                  className={`rounded-full px-1.5 text-xs tabular-nums ${selected ? 'bg-stone-950/15' : 'bg-stone-800 text-stone-400'}`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        <div
          id={`panel-${tab}`}
          role="tabpanel"
          aria-labelledby={`tab-${tab}`}
          tabIndex={0}
          className="p-3 sm:p-5"
        >
          {tab === 'schedule' ? <ScheduleTab items={plan.schedule} /> : null}
          {tab === 'budget' ? (
            <BudgetTab items={plan.budget} total={input.budget} guests={input.guests} />
          ) : null}
          {tab === 'checklist' ? (
            <ChecklistTab key={planKey} items={plan.checklist} planKey={planKey} />
          ) : null}
          {tab === 'audit' ? (
            <div className="space-y-8">
              <AuditTrail entries={plan.audit} rounds={plan.rounds} />
              <div>
                <h3 className="mb-3 font-semibold">Risks &amp; mitigations</h3>
                <RisksPanel risks={plan.risks} />
              </div>
              {plan.constraints.length > 0 ? (
                <div>
                  <h3 className="mb-2 font-semibold">Constraints Mastermind enforced</h3>
                  <ul className="list-inside list-disc space-y-1 text-sm text-stone-300">
                    {plan.constraints.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <PrintPlan plan={plan} allocated={allocated} />
    </section>
  );
}

/** Print-only rendering with every section expanded (used by window.print()). */
function PrintPlan({ plan, allocated }: { plan: PlanResult; allocated: number }) {
  return (
    <div className="print-only print-plan">
      <h2>Schedule</h2>
      <table>
        <thead>
          <tr>
            <th>Time</th>
            <th>Activity</th>
            <th>Owner</th>
          </tr>
        </thead>
        <tbody>
          {plan.schedule.map((s) => (
            <tr key={`${s.time_start}-${s.activity}`}>
              <td>
                {s.time_start}–{s.time_end}
              </td>
              <td>{s.activity}</td>
              <td>{s.owner}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="print-section">
        <h2>
          Budget ({formatINR(allocated)} of {formatINR(plan.input.budget)})
        </h2>
        <table>
          <thead>
            <tr>
              <th>Category</th>
              <th>Amount</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {plan.budget.map((b) => (
              <tr key={b.category}>
                <td>{b.category}</td>
                <td>{formatINR(b.amount)}</td>
                <td>{b.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="print-section">
        <h2>Checklist</h2>
        <table>
          <thead>
            <tr>
              <th>Done</th>
              <th>Task</th>
              <th>Due</th>
              <th>Priority</th>
            </tr>
          </thead>
          <tbody>
            {plan.checklist.map((c) => (
              <tr key={c.task}>
                <td>☐</td>
                <td>{c.task}</td>
                <td>{dueLabel(c.due)}</td>
                <td>{c.priority}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {plan.audit.length > 0 ? (
          <>
            <h2>Audit trail</h2>
            <ul>
              {plan.audit.map((a, i) => (
                <li key={`${a.code}-${i}`}>
                  [{a.status}] {a.issue}
                  {a.fix ? ` → ${a.fix}` : ''}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </div>
  );
}
