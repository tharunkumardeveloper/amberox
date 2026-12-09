import { useState } from 'react';
import { Header } from './components/Header';
import type { Phase } from './components/layout/DesktopShell';
import { MobileNav } from './components/MobileChrome';
import { SavedPlansDialog } from './components/SavedPlansDialog';
import { useAppController, useChatActions } from './hooks/useAppController';
import { useLayoutState } from './hooks/useLayoutState';
import { useMediaQuery } from './hooks/useMediaQuery';
import type { PlanRunState } from './hooks/usePlanRun';
import type { ViewContext } from './views/context';
import { DesktopLayout, MobileLayout } from './views/Layouts';

function phaseOf(state: PlanRunState): Phase {
  return state.status === 'error' && state.fieldErrors ? 'idle' : state.status;
}

/** Root: chat-first concierge + mission-control stage (desktop), or three views (mobile). */
export default function App() {
  const app = useAppController();
  const chat = useChatActions(app);
  const layout = useLayoutState(app.state);
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [draft, setDraft] = useState('');
  const [plansOpen, setPlansOpen] = useState(false);
  const ctx: ViewContext = { app, chat, layout, isDesktop, draft, setDraft };
  const phase = phaseOf(app.state);
  const goHome = () => {
    chat.goHome();
    layout.setView('chat');
  };
  const Layout = isDesktop ? DesktopLayout : MobileLayout;

  return (
    <div className="app-shell flex h-dvh flex-col overflow-hidden">
      <div className="aurora" aria-hidden="true">
        <div className="aurora-grid" />
      </div>
      <Header onOpenPlans={() => setPlansOpen(true)} onHome={goHome} />
      <p className="sr-only" role="status" aria-live="polite">
        {layout.announcement}
      </p>
      <Layout ctx={ctx} phase={phase} onNewPlan={goHome} />
      {isDesktop ? null : (
        <MobileNav
          view={layout.view}
          onChange={layout.setView}
          running={app.state.status === 'running'}
          eventCount={app.state.events.length}
          planReady={app.state.status === 'done'}
        />
      )}
      <SavedPlansDialog
        open={plansOpen}
        onClose={() => setPlansOpen(false)}
        onOpenPlan={chat.openSaved}
      />
    </div>
  );
}
