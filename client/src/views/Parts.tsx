import type { ReactNode } from 'react';
import { openBrief, type ViewContext } from './context';
import { BriefCard } from '../components/brief/BriefCard';
import { ConversationPanel } from '../components/ConversationPanel';
import { LiveStage } from '../components/LiveStage';
import { PlanView } from '../components/plan/PlanView';
import { emailResult, saveResult } from '../hooks/useAppController';

/** The editable brief; starting a run closes the phone sheet. */
export function BriefView({ ctx }: { ctx: ViewContext }) {
  const { app, layout } = ctx;
  const { state } = app;
  const start = (run: () => void) => {
    layout.setSheetOpen(false);
    run();
  };
  return (
    <BriefCard
      values={app.form}
      onChange={app.setForm}
      onSubmit={(input) => start(() => app.runLive(input))}
      onRecorded={() => start(app.runRecorded)}
      serverErrors={state.status === 'error' ? state.fieldErrors : undefined}
      disabled={state.status === 'running'}
      flash={app.concierge.flash}
    />
  );
}

/** The live task graph while the trio works (and failures / retries). */
export function LiveView({ ctx }: { ctx: ViewContext }) {
  const { app, chat } = ctx;
  const { state } = app;
  return (
    <LiveStage
      run={state}
      onRunLive={app.runRecordedLive}
      onRecorded={app.runRecorded}
      onRetry={state.recorded || state.input ? app.retry : undefined}
      onEdit={() => {
        chat.editBrief();
        openBrief(ctx)();
      }}
    />
  );
}

/** The verified plan, or nothing until a run completes. */
export function PlanPanel({ ctx, onNewPlan }: { ctx: ViewContext; onNewPlan: () => void }) {
  const { app } = ctx;
  const { state } = app;
  if (state.status !== 'done' || !state.result) return null;
  const first = state.events[0];
  const cached = first?.type === 'run_started' && Boolean(first.cached) && state.source === 'live';
  return (
    <PlanView
      key={state.runId}
      plan={state.result}
      events={state.events}
      cached={cached}
      recorded={state.recorded}
      previous={app.previous}
      emailEnabled={Boolean(app.config?.emailEnabled)}
      onRunLive={app.runRecordedLive}
      onSave={() => saveResult(state.result)}
      onEmail={(email) => emailResult(email, state.result)}
      onNewPlan={onNewPlan}
      onReplan={app.replanWith}
      onEdited={app.applyEdit}
    />
  );
}

interface ConversationProps {
  ctx: ViewContext;
  className: string;
  aboveComposer?: ReactNode;
  onCollapse?: () => void;
}

/** The concierge chat, wired to the controller. */
export function Conversation({ ctx, className, aboveComposer, onCollapse }: ConversationProps) {
  const { app, chat, layout, draft, setDraft } = ctx;
  return (
    <ConversationPanel
      className={className}
      thread={app.concierge.thread}
      pending={app.concierge.pending}
      run={app.state}
      chatEnabled={app.chatEnabled}
      model={app.config?.model}
      draft={draft}
      onDraft={setDraft}
      onSend={(text) => chat.send(text, () => setDraft(''))}
      onRecorded={app.runRecorded}
      onCancel={() => {
        chat.cancel();
        layout.setView('chat');
      }}
      onReplan={() => chat.replan(openBrief(ctx))}
      form={app.form}
      aboveComposer={aboveComposer}
      onCollapse={onCollapse}
    />
  );
}
