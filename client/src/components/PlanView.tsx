/*
 * How might we make the final plan ready to use, not just ready to read?
 * → A verified summary up top, the plan in focused tabs (with the graph that
 *   built it), and one-click actions: copy, print/PDF, .ics, save and email.
 */
import { useRef, useState, type KeyboardEvent } from 'react';
import { AuditTrail } from './AuditTrail';
import { BudgetTab } from './BudgetTab';
import { ChecklistTab } from './ChecklistTab';
import { ChecksStrip } from './ChecksStrip';
import { CountUp } from './CountUp';
import { GraphStage } from './GraphStage';
import { RecordedBanner } from './LiveStage';
import { RisksPanel } from './RisksPanel';
import { ScheduleTab } from './ScheduleTab';
import { VerifiedBadge } from './VerifiedBadge';
import { allocatedTotal } from '../lib/budget';
import { dueLabel, formatDate, formatDuration, formatINR } from '../lib/format';
import { downloadIcs } from '../lib/ics';
import { planToText } from '../lib/planText';
import type { PlanResult, StreamEvent } from '../types';

const ACTION = 'btn-ghost min-h-11 px-3 py-1.5 lg:min-h-9';

type TabId = 'schedule' | 'budget' | 'checklist' | 'audit' | 'graph';

const TABS: { id: TabId; label: string }[] = [
  { id: 'schedule', label: 'Schedule' },
  { id: 'budget', label: 'Budget' },
  { id: 'checklist', label: 'Checklist' },
  { id: 'audit', label: 'Audit trail' },
  { id: 'graph', label: 'Graph' },
];

interface PlanViewProps {
  plan: PlanResult;
  events: StreamEvent[];
  cached: boolean;
  recorded: boolean;
  onRunLive: () => void;
  canSave: boolean;
  emailEnabled: boolean;
  onSave: () => Promise<string>;
  onEmail: (email: string) => Promise<string>;
  onNewPlan: () => void;
}

/** The finished, checked plan with tabs and actions. */
export function PlanView({
  plan,
  events,
  cached,
  recorded,
  onRunLive,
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
    graph: null,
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

  const stats: { label: string; value: number; format: (n: number) => string; warn?: boolean }[] = [
    { label: 'Total budget', value: input.budget, format: formatINR },
    {
      label: 'Allocated',
      value: allocated,
      format: formatINR,
      warn: allocated > input.budget,
    },
    {
      label: 'Per guest',
      value: allocated / Math.max(1, input.guests),
      format: formatINR,
    },
    { label: 'Issues caught', value: plan.audit.length, format: (n) => String(Math.round(n)) },
    { label: 'Fixed', value: fixed, format: (n) => String(Math.round(n)) },
    { label: 'Planned in', value: plan.durationMs, format: formatDuration },
  ];

  return (
    <section aria-labelledby="plan-title" className="print-expand flex flex-col gap-3">
      {recorded ? <RecordedBanner onRunLive={onRunLive} /> : null}
      <div className="panel print-expand shrink-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-stone-400 tabular-nums">
              {formatDate(input.date)} · {input.guests} guests
              {input.city ? ` · ${input.city}` : ''}
              {input.startTime && input.endTime ? ` · ${input.startTime}–${input.endTime}` : ''}
            </p>
            <h2
              id="plan-title"
              className="mt-0.5 truncate text-xl font-bold tracking-tight sm:text-2xl"
              title={input.eventType}
            >
              {input.eventType}
            </h2>
            <p className="mt-1 line-clamp-2 text-sm text-stone-300" title={plan.summary}>
              {plan.summary}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <VerifiedBadge verified={plan.verified} />
            {plan.source === 'rules' ? (
              <span
                className="rounded-full border border-amber-500/60 px-2.5 py-0.5 text-xs text-amber-200"
                title="The AI models were unavailable, so this plan came from templates. It passed the same 5 checks."
              >
                Rule-based planner (no AI)
              </span>
            ) : null}
            {cached && !recorded ? (
              <span className="rounded-full border border-stone-700 px-2.5 py-0.5 text-xs text-stone-300">
                ⚡ Instant replay from cache
              </span>
            ) : null}
            <span className="text-[11px] text-stone-400">
              {plan.rounds} revision round{plan.rounds === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <div className="mt-3">
          <ChecksStrip checks={plan.checks} />
        </div>

        <dl className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {stats.map((s) => (
            <div
              key={s.label}
              className="rounded-xl border border-stone-800 bg-stone-950/50 px-2.5 py-2"
            >
              <dt className="truncate text-[11px] text-stone-400">{s.label}</dt>
              <dd
                className={`mt-0.5 truncate text-sm font-semibold tabular-nums sm:text-base ${s.warn ? 'text-rose-300' : 'text-stone-100'}`}
              >
                <CountUp value={s.value} format={s.format} />
              </dd>
            </div>
          ))}
        </dl>

        <div className="no-print mt-3 flex flex-wrap gap-2" aria-label="Plan actions" role="group">
          <button type="button" className={ACTION} onClick={() => void copy()}>
            Copy
          </button>
          <button type="button" className={ACTION} onClick={() => window.print()}>
            Print / PDF
          </button>
          <button type="button" className={ACTION} onClick={() => downloadIcs(plan)}>
            .ics
          </button>
          <button
            type="button"
            className={ACTION}
            onClick={() => void save()}
            disabled={!canSave || busy === 'save'}
            title="Save to My plans on this device"
          >
            {busy === 'save' ? 'Saving…' : 'Save'}
          </button>
          {emailEnabled ? (
            <button
              type="button"
              className={ACTION}
              aria-expanded={showEmail}
              aria-controls="email-form"
              onClick={() => setShowEmail((v) => !v)}
            >
              Email
            </button>
          ) : null}
          <button
            type="button"
            className="btn-primary min-h-11 px-3 py-1.5 sm:ml-auto lg:min-h-9"
            onClick={onNewPlan}
          >
            Plan another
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
                className="field py-2"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="you@example.com"
                required
              />
            </div>
            <button type="submit" className="btn-primary min-h-11" disabled={busy === 'email'}>
              {busy === 'email' ? 'Sending…' : 'Send'}
            </button>
          </form>
        ) : null}
      </div>

      <p
        className={`no-print pointer-events-none fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-full border border-amber-400/40 bg-stone-900/95 px-4 py-2 text-sm text-amber-200 shadow-xl transition-opacity lg:bottom-6 ${toast ? 'opacity-100' : 'opacity-0'}`}
        role="status"
        aria-live="polite"
      >
        {toast}
      </p>

      <div className="panel no-print flex flex-col p-2">
        <div
          role="tablist"
          aria-label="Plan sections"
          className="thin-scroll sticky -top-4 z-10 flex shrink-0 gap-1 overflow-x-auto rounded-xl bg-stone-900 p-1 shadow-lg shadow-black/30"
        >
          {TABS.map((t, i) => {
            const selected = tab === t.id;
            const count =
              t.id === 'schedule'
                ? plan.schedule.length
                : t.id === 'budget'
                  ? plan.budget.length
                  : t.id === 'checklist'
                    ? plan.checklist.length
                    : t.id === 'audit'
                      ? plan.audit.length
                      : null;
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
                className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition-colors ${
                  selected
                    ? 'bg-amber-400 text-stone-950'
                    : 'text-stone-300 hover:bg-stone-800 hover:text-stone-100'
                }`}
              >
                {t.label}
                {count !== null ? (
                  <span
                    className={`rounded-full px-1.5 text-xs tabular-nums ${selected ? 'bg-stone-950/15' : 'bg-stone-800 text-stone-400'}`}
                  >
                    {count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <div
          id={`panel-${tab}`}
          role="tabpanel"
          aria-labelledby={`tab-${tab}`}
          tabIndex={0}
          className="motion-stage-in p-2 sm:p-3"
          key={tab}
        >
          {tab === 'schedule' ? <ScheduleTab items={plan.schedule} /> : null}
          {tab === 'budget' ? (
            <BudgetTab items={plan.budget} total={input.budget} guests={input.guests} />
          ) : null}
          {tab === 'checklist' ? (
            <ChecklistTab key={planKey} items={plan.checklist} planKey={planKey} />
          ) : null}
          {tab === 'graph' ? (
            <GraphStage events={events} running={false} className="h-[26rem] lg:h-[34rem]" />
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
