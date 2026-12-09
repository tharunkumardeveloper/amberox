/*
 * How might we make the final plan ready to use, not just ready to read?
 * → Desktop: a summary column (proof of checking, readiness, actions, what-if)
 *   beside the plan itself, whose tabs sit at the very top: nothing to scroll
 *   to. Mobile: the same pieces stacked, with the tab bar sticky.
 */
import { RecordedBanner } from '../LiveStage';
import { EditPanel } from './EditPanel';
import { PlanActions } from './PlanActions';
import { PlanSummary } from './PlanSummary';
import { PlanTabs } from './PlanTabs';
import { PrintPlan } from './PrintPlan';
import { ReplanDiff } from './ReplanDiff';
import { WhatIfPanel } from './WhatIfPanel';
import type { EventInput, PlanResult, StreamEvent } from '../../types';

export interface PlanViewProps {
  plan: PlanResult;
  events: StreamEvent[];
  cached: boolean;
  recorded: boolean;
  /** The plan before a what-if re-plan, to show what changed. */
  previous?: PlanResult;
  emailEnabled: boolean;
  onRunLive: () => void;
  onSave: () => Promise<string>;
  onEmail: (email: string) => Promise<string>;
  onNewPlan: () => void;
  onReplan: (input: EventInput) => void;
  /** Applies an edit made in the organiser's own words. */
  onEdited: (patch: Partial<PlanResult>) => void;
}

/** The finished, checked plan. */
export function PlanView(props: PlanViewProps) {
  const { plan, events, recorded, previous } = props;
  const planKey = `${plan.input.eventType}|${plan.input.date}|${plan.generatedAt}`;
  return (
    <section
      aria-labelledby="plan-title"
      className="print-expand flex flex-col gap-3 pb-20 lg:grid lg:pb-0 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(19rem,23rem)_1fr]"
    >
      <aside className="thin-scroll flex flex-col gap-3 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
        {recorded ? <RecordedBanner onRunLive={props.onRunLive} /> : null}
        <PlanSummary plan={plan} cached={props.cached} recorded={recorded} />
        <EditPanel plan={plan} onEdited={props.onEdited} />
        <WhatIfPanel input={plan.input} onReplan={props.onReplan} />
      </aside>
      <div className="flex min-h-0 flex-col">
        <PlanActions
          plan={plan}
          emailEnabled={props.emailEnabled}
          onSave={props.onSave}
          onEmail={props.onEmail}
          onNewPlan={props.onNewPlan}
        />
        {previous ? <ReplanDiff before={previous} after={plan} /> : null}
        <PlanTabs plan={plan} events={events} planKey={planKey} />
      </div>
      <PrintPlan plan={plan} />
    </section>
  );
}
