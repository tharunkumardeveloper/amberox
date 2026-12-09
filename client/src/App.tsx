import { useEffect, useState, type ReactNode } from 'react';
import { BriefCard } from './components/BriefCard';
import { ConversationPanel } from './components/ConversationPanel';
import { Header } from './components/Header';
import { LiveStage } from './components/LiveStage';
import { BottomSheet, BriefBar, MobileNav, type MobileView } from './components/MobileChrome';
import { PlanView } from './components/PlanView';
import { SavedPlansDialog } from './components/SavedPlansDialog';
import { TrioLoop } from './components/TrioLoop';
import { useAuth } from './hooks/useAuth';
import { useConcierge } from './hooks/useConcierge';
import { useMediaQuery } from './hooks/useMediaQuery';
import { usePlanRun, type PlanRunState } from './hooks/usePlanRun';
import { ApiError, emailPlan, fetchConfig } from './lib/api';
import { mergeDraft } from './lib/brief';
import { EMPTY_FORM, inputToForm, validateForm, type FormValues } from './lib/example';
import { savePlan } from './lib/plans';
import type { ApiConfig, EventInput } from './types';

type Phase = 'idle' | 'running' | 'error' | 'done';

function phaseOf(state: PlanRunState): Phase {
  if (state.status === 'error' && state.fieldErrors) return 'idle';
  return state.status;
}

/** One-line summary that replaces a finished run in the thread when a new one starts. */
function summarizeRun(state: PlanRunState): string {
  if (state.status === 'done' && state.result) {
    return `Earlier plan · ${state.result.input.eventType} · ${state.result.verified ? 'Verified ✓' : 'Needs attention'}`;
  }
  if (state.status === 'error') return 'Earlier run · stopped';
  return 'Earlier run · cancelled';
}

/** Root: chat-first concierge + mission-control stage (desktop), or three views (mobile). */
export default function App() {
  const { state, start, startExample, cancel, reset, loadPlan } = usePlanRun();
  const concierge = useConcierge();
  const auth = useAuth();
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [form, setForm] = useState<FormValues>(EMPTY_FORM);
  const [draft, setDraft] = useState('');
  const [config, setConfig] = useState<ApiConfig | null>(null);
  const [plansOpen, setPlansOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [view, setView] = useState<MobileView>('chat');
  const [announcement, setAnnouncement] = useState('');
  const [seenStatus, setSeenStatus] = useState(state.status);

  useEffect(() => {
    fetchConfig()
      .then(setConfig)
      .catch(() => setConfig(null));
  }, []);

  // Follow the run on small screens: Live while it streams, Plan when done.
  if (seenStatus !== state.status) {
    setSeenStatus(state.status);
    if (state.status === 'running') {
      setView('live');
      setAnnouncement('Run started. Showing the live view.');
    } else if (state.status === 'done') {
      setView('plan');
      setAnnouncement('Plan ready. Showing the plan.');
    } else if (state.status === 'error') {
      if (state.fieldErrors) {
        setView('chat');
        setSheetOpen(true);
      } else setView('live');
      setAnnouncement('The run stopped. See the error details.');
    }
  }

  const phase = phaseOf(state);
  const running = state.status === 'running';
  const chatEnabled = config ? config.chatEnabled === true : true;
  const validation = validateForm(form);

  const runLive = (input: EventInput) => {
    concierge.addRun(state.runId + 1, summarizeRun(state));
    setForm(inputToForm(input));
    setSheetOpen(false);
    void start(input);
  };

  const runRecorded = () => {
    concierge.addRun(state.runId + 1, summarizeRun(state));
    // Prefill the example brief only if the user hasn't started their own.
    const untouched = Object.values(form).every((v) => v.trim() === '');
    if (config?.exampleInput && untouched) setForm(inputToForm(config.exampleInput));
    setSheetOpen(false);
    void startExample(config?.exampleInput ?? null);
  };

  /** "Run it live instead": same brief as the recorded run, through the real agents. */
  const runRecordedLive = () => {
    const input = state.result?.input ?? state.input ?? config?.exampleInput;
    if (input) runLive(input);
  };

  const send = (text: string) => {
    if (!chatEnabled) {
      concierge.addNote(
        'The concierge is offline right now. Fill in the brief card directly — the planning trio still works.',
        'error',
      );
      return;
    }
    setDraft('');
    void concierge.send(text, {
      form,
      planReady: state.status === 'done',
      apply: (brief) => setForm((current) => mergeDraft(current, brief)),
    });
  };

  const replan = () => {
    if (validation.input) runLive(validation.input);
    else {
      concierge.addNote('The brief needs a fix before I can re-plan. Open the brief to check it.');
      if (!isDesktop) setSheetOpen(true);
    }
  };

  const editBrief = () => {
    if (state.input) setForm(inputToForm(state.input));
    reset();
    if (!isDesktop) {
      setView('chat');
      setSheetOpen(true);
    }
  };

  const goHome = () => {
    reset();
    setForm(EMPTY_FORM);
    setView('chat');
    if (state.status !== 'idle')
      concierge.addNote('Starting fresh — tell me about the next event.');
  };

  const handleCancel = () => {
    cancel();
    concierge.addNote('Run cancelled. Your brief is unchanged.');
    setView('chat');
  };

  const openSaved = (plan: Parameters<typeof loadPlan>[0]) => {
    loadPlan(plan);
    setForm(inputToForm(plan.input));
    concierge.addNote(`Opened your saved plan “${plan.input.eventType}”.`);
  };

  const handleSave = async (): Promise<string> => {
    if (!state.result) return 'Nothing to save yet.';
    try {
      const user = auth.user ?? (await auth.signIn());
      if (!user) return 'Sign in with Google to save plans.';
      await savePlan(user.uid, state.result);
      return 'Saved to My plans ✓';
    } catch {
      return 'Could not save the plan. Please try again.';
    }
  };

  const handleEmail = async (email: string): Promise<string> => {
    if (!state.result) return 'Nothing to send yet.';
    try {
      await emailPlan(email, state.result);
      return `Plan sent to ${email} ✓`;
    } catch (error) {
      return error instanceof ApiError
        ? error.message
        : 'Email is unavailable right now. Use Copy or .ics instead.';
    }
  };

  const cached =
    state.events[0]?.type === 'run_started' && state.events[0].cached && state.source === 'live';

  const briefCard = (
    <BriefCard
      values={form}
      onChange={setForm}
      onSubmit={runLive}
      onRecorded={runRecorded}
      serverErrors={state.status === 'error' ? state.fieldErrors : undefined}
      disabled={running}
      flash={concierge.flash}
    />
  );

  const liveStage = (
    <LiveStage
      run={state}
      onRunLive={runRecordedLive}
      onRecorded={runRecorded}
      onRetry={
        state.recorded
          ? runRecorded
          : state.input
            ? () => runLive(state.input as EventInput)
            : undefined
      }
      onEdit={editBrief}
    />
  );

  const planView =
    state.status === 'done' && state.result ? (
      <PlanView
        key={state.runId}
        plan={state.result}
        events={state.events}
        cached={Boolean(cached)}
        recorded={state.recorded}
        onRunLive={runRecordedLive}
        canSave={auth.enabled}
        emailEnabled={Boolean(config?.emailEnabled)}
        onSave={handleSave}
        onEmail={handleEmail}
        onNewPlan={goHome}
      />
    ) : null;

  const conversation = (className: string, aboveComposer?: ReactNode) => (
    <ConversationPanel
      className={className}
      thread={concierge.thread}
      pending={concierge.pending}
      run={state}
      chatEnabled={chatEnabled}
      model={config?.model}
      draft={draft}
      onDraft={setDraft}
      onSend={send}
      onRecorded={runRecorded}
      onCancel={handleCancel}
      onReplan={replan}
      form={form}
      aboveComposer={aboveComposer}
    />
  );

  return (
    <div className="app-shell flex h-dvh flex-col overflow-hidden">
      <div className="aurora" aria-hidden="true">
        <div className="aurora-grid" />
      </div>
      <Header
        user={auth.user}
        authEnabled={auth.enabled}
        authBusy={auth.busy}
        onSignIn={() => void auth.signIn()}
        onSignOut={() => void auth.signOut()}
        onOpenPlans={() => setPlansOpen(true)}
        onHome={goHome}
      />
      {auth.error ? (
        <p
          role="alert"
          className="no-print mx-4 mt-2 shrink-0 rounded-xl border border-rose-400/40 bg-rose-400/10 p-2.5 text-sm text-rose-200"
        >
          {auth.error}
        </p>
      ) : null}
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      {isDesktop ? (
        <main
          id="main"
          tabIndex={-1}
          className="app-shell grid min-h-0 flex-1 grid-cols-12 gap-4 p-4"
        >
          <h1 className="sr-only">
            Amberox: AI event planner where an agent trio plans, checks and fixes your event
          </h1>
          {conversation('panel no-print col-span-5')}
          <section
            aria-label="Stage"
            className="panel print-expand col-span-7 flex min-h-0 flex-col overflow-hidden"
          >
            <div
              key={phase}
              className={`motion-stage-in print-expand min-h-0 flex-1 p-4 ${phase === 'idle' ? 'thin-scroll overflow-y-auto' : 'flex flex-col'}`}
            >
              {phase === 'idle' ? (
                <div className="mx-auto max-w-2xl space-y-4">
                  {briefCard}
                  <TrioLoop />
                </div>
              ) : phase === 'done' ? (
                planView
              ) : (
                liveStage
              )}
            </div>
          </section>
        </main>
      ) : (
        <main id="main" tabIndex={-1} className="app-shell flex min-h-0 flex-1 flex-col">
          <h1 className="sr-only">
            Amberox: AI event planner where an agent trio plans, checks and fixes your event
          </h1>
          {view === 'chat' ? (
            conversation(
              'no-print min-h-0 flex-1',
              <BriefBar
                values={form}
                valid={Boolean(validation.input)}
                flashKey={concierge.flash.key}
                onOpen={() => setSheetOpen(true)}
                onStart={() => validation.input && runLive(validation.input)}
                disabled={running}
              />,
            )
          ) : (
            <div
              key={view}
              className="motion-stage-in thin-scroll print-expand flex min-h-0 flex-1 flex-col overflow-y-auto p-3"
            >
              {view === 'live' ? (
                phase === 'idle' ? (
                  <EmptyView
                    title="No run yet"
                    body="Chat with the concierge or fill in the brief, then assemble the trio. Their task graph grows here, live."
                    onBrief={() => setSheetOpen(true)}
                    onRecorded={runRecorded}
                  />
                ) : (
                  <div className="flex min-h-[32rem] flex-1 flex-col">{liveStage}</div>
                )
              ) : (
                (planView ?? (
                  <EmptyView
                    title={running ? 'The trio is still working' : 'No plan yet'}
                    body={
                      running
                        ? 'The plan appears here the moment Devil’s Advocate approves it.'
                        : 'Your verified plan — schedule, budget, checklist and audit trail — will appear here.'
                    }
                    onBrief={running ? undefined : () => setSheetOpen(true)}
                    onRecorded={running ? undefined : runRecorded}
                  />
                ))
              )}
            </div>
          )}
          <BottomSheet
            open={sheetOpen}
            onClose={() => setSheetOpen(false)}
            labelledBy="brief-title"
          >
            {briefCard}
          </BottomSheet>
        </main>
      )}

      {!isDesktop ? (
        <MobileNav
          view={view}
          onChange={setView}
          running={running}
          eventCount={state.events.length}
          planReady={state.status === 'done'}
        />
      ) : null}

      {auth.user ? (
        <SavedPlansDialog
          open={plansOpen}
          uid={auth.user.uid}
          onClose={() => setPlansOpen(false)}
          onOpenPlan={openSaved}
        />
      ) : null}
    </div>
  );
}

function EmptyView({
  title,
  body,
  onBrief,
  onRecorded,
}: {
  title: string;
  body: string;
  onBrief?: () => void;
  onRecorded?: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col justify-center gap-4 py-6">
      <div className="text-center">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-stone-400">{body}</p>
      </div>
      <TrioLoop />
      {onBrief || onRecorded ? (
        <div className="flex flex-col gap-2">
          {onBrief ? (
            <button type="button" className="btn-primary min-h-11" onClick={onBrief}>
              Open the brief
            </button>
          ) : null}
          {onRecorded ? (
            <button type="button" className="btn-ghost min-h-11" onClick={onRecorded}>
              <span aria-hidden="true">▶</span> Watch a recorded run
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
