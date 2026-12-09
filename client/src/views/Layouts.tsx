import { BriefView, Conversation, LiveView, PlanPanel } from './Parts';
import type { ViewContext } from './context';
import { DesktopShell, type Phase } from '../components/layout/DesktopShell';
import { EmptyView } from '../components/layout/EmptyView';
import { MobileShell } from '../components/layout/MobileShell';
import { BottomSheet, BriefBar } from '../components/MobileChrome';
import { TrioBar } from '../components/TrioBar';

interface LayoutProps {
  ctx: ViewContext;
  phase: Phase;
  onNewPlan: () => void;
}

/** Desktop: chat on the left (folds to a rail once the plan is ready), trio + stage on the right. */
export function DesktopLayout({ ctx, phase, onNewPlan }: LayoutProps) {
  const { app, layout } = ctx;
  const done = phase === 'done';
  const stage = {
    idle: (
      <div className="mx-auto w-full max-w-4xl">
        <BriefView ctx={ctx} />
      </div>
    ),
    running: <LiveView ctx={ctx} />,
    error: <LiveView ctx={ctx} />,
    done: <PlanPanel ctx={ctx} onNewPlan={onNewPlan} />,
  }[phase];
  return (
    <DesktopShell
      phase={phase}
      chatCollapsed={layout.chatCollapsed && done}
      onShowChat={() => layout.setChatCollapsed(false)}
      conversation={
        <Conversation
          ctx={ctx}
          className="panel w-full"
          onCollapse={done ? () => layout.setChatCollapsed(true) : undefined}
        />
      }
      trio={<TrioBar events={app.state.events} running={app.state.status === 'running'} />}
      stage={stage}
    />
  );
}

function MobileBriefBar({ ctx }: { ctx: ViewContext }) {
  const { app, layout } = ctx;
  return (
    <BriefBar
      values={app.form}
      valid={Boolean(app.validation.input)}
      flashKey={app.concierge.flash.key}
      onOpen={() => layout.setSheetOpen(true)}
      onStart={() => app.validation.input && app.runLive(app.validation.input)}
      disabled={app.state.status === 'running'}
    />
  );
}

/** Placeholder for the plan view while there is no plan yet. */
function NoPlanYet({ ctx }: { ctx: ViewContext }) {
  const running = ctx.app.state.status === 'running';
  if (running) {
    return (
      <EmptyView
        title="The trio is still working"
        body="The plan appears here the moment Devil’s Advocate approves it."
      />
    );
  }
  return (
    <EmptyView
      title="No plan yet"
      body="Your verified plan — schedule, budget, checklist and audit trail — will appear here."
      onBrief={() => ctx.layout.setSheetOpen(true)}
      onRecorded={ctx.app.runRecorded}
    />
  );
}

/** Phones: the trio bar on top of three views (chat, live graph, plan) and a brief sheet. */
export function MobileLayout({ ctx, phase, onNewPlan }: LayoutProps) {
  const { app, layout } = ctx;
  const live =
    phase === 'idle' ? (
      <EmptyView
        title="No run yet"
        body="Chat with the concierge or fill in the brief, then assemble the trio. Their task graph grows here, live."
        onBrief={() => layout.setSheetOpen(true)}
        onRecorded={app.runRecorded}
      />
    ) : (
      <div className="flex min-h-[32rem] flex-1 flex-col">
        <LiveView ctx={ctx} />
      </div>
    );
  const plan =
    phase === 'done' ? <PlanPanel ctx={ctx} onNewPlan={onNewPlan} /> : <NoPlanYet ctx={ctx} />;
  return (
    <MobileShell
      view={layout.view}
      trio={<TrioBar events={app.state.events} running={app.state.status === 'running'} compact />}
      chat={
        <Conversation
          ctx={ctx}
          className="no-print min-h-0 flex-1"
          aboveComposer={<MobileBriefBar ctx={ctx} />}
        />
      }
      live={live}
      plan={plan}
      sheet={
        <BottomSheet
          open={layout.sheetOpen}
          onClose={() => layout.setSheetOpen(false)}
          labelledBy="brief-title"
        >
          <BriefView ctx={ctx} />
        </BottomSheet>
      }
    />
  );
}
