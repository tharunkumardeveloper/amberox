/*
 * How might the plan's sections be one click away, never a scroll away?
 * → A large tab bar pinned at the top of the plan column, with item counts,
 *   arrow-key navigation (ARIA tabs pattern) and the content right below.
 */
import { useRef, useState, type KeyboardEvent } from 'react';
import { BudgetTab } from '../BudgetTab';
import { ChecklistTab } from '../ChecklistTab';
import { GraphStage } from '../GraphStage';
import { ScheduleTab } from '../ScheduleTab';
import { AuditTab } from './AuditTab';
import { RunSheetTab } from './RunSheetTab';
import { StressTestTab } from './StressTestTab';
import type { PlanResult, StreamEvent } from '../../types';

type TabId = 'schedule' | 'budget' | 'checklist' | 'stress' | 'dayof' | 'audit' | 'graph';

const TABS: { id: TabId; label: string; count?: (plan: PlanResult) => number }[] = [
  { id: 'schedule', label: 'Schedule', count: (p) => p.schedule.length },
  { id: 'budget', label: 'Budget', count: (p) => p.budget.length },
  { id: 'checklist', label: 'Checklist', count: (p) => p.checklist.length },
  { id: 'stress', label: 'Stress test' },
  { id: 'dayof', label: 'Day-of' },
  { id: 'audit', label: 'Audit trail', count: (p) => p.audit.length },
  { id: 'graph', label: 'Graph' },
];

const NAV_KEYS: Record<string, (index: number) => number> = {
  ArrowRight: (i) => (i + 1) % TABS.length,
  ArrowLeft: (i) => (i - 1 + TABS.length) % TABS.length,
  Home: () => 0,
  End: () => TABS.length - 1,
};

function TabPanel({
  tab,
  plan,
  events,
  planKey,
}: {
  tab: TabId;
  plan: PlanResult;
  events: StreamEvent[];
  planKey: string;
}) {
  switch (tab) {
    case 'schedule':
      return <ScheduleTab items={plan.schedule} />;
    case 'budget':
      return <BudgetTab items={plan.budget} total={plan.input.budget} guests={plan.input.guests} />;
    case 'checklist':
      return (
        <ChecklistTab key={planKey} items={plan.checklist} planKey={planKey} input={plan.input} />
      );
    case 'stress':
      return <StressTestTab key={planKey} plan={plan} />;
    case 'dayof':
      return <RunSheetTab key={planKey} input={plan.input} schedule={plan.schedule} />;
    case 'audit':
      return <AuditTab plan={plan} />;
    default:
      return (
        <GraphStage
          events={events}
          running={false}
          className="h-[26rem] lg:h-[calc(100dvh-14rem)]"
        />
      );
  }
}

/** Tab bar + the selected section. */
export function PlanTabs({
  plan,
  events,
  planKey,
}: {
  plan: PlanResult;
  events: StreamEvent[];
  planKey: string;
}) {
  const [tab, setTab] = useState<TabId>('schedule');
  const refs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});
  const onKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = NAV_KEYS[event.key]?.(index);
    if (next === undefined) return;
    event.preventDefault();
    setTab(TABS[next].id);
    refs.current[TABS[next].id]?.focus();
  };

  return (
    <div className="panel no-print flex min-h-0 flex-1 flex-col p-2">
      <div
        role="tablist"
        aria-label="Plan sections"
        className="thin-scroll sticky top-0 z-10 flex shrink-0 gap-1 overflow-x-auto rounded-xl bg-stone-900 p-1 shadow-lg shadow-black/30"
      >
        {TABS.map((t, i) => {
          const selected = tab === t.id;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[t.id] = el;
              }}
              id={`tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition-colors ${
                selected
                  ? 'bg-amber-400 text-stone-950 shadow-md shadow-amber-500/20'
                  : 'text-stone-300 hover:bg-stone-800 hover:text-stone-100'
              }`}
            >
              {t.label}
              {t.count ? (
                <span
                  className={`rounded-full px-1.5 text-xs tabular-nums ${selected ? 'bg-stone-950/15' : 'bg-stone-800 text-stone-400'}`}
                >
                  {t.count(plan)}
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
        className="motion-stage-in thin-scroll min-h-0 flex-1 p-2 sm:p-3 lg:overflow-y-auto"
        key={tab}
      >
        <TabPanel tab={tab} plan={plan} events={events} planKey={planKey} />
      </div>
    </div>
  );
}
