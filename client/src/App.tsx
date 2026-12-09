import { useEffect, useRef, useState } from 'react';
import { AgentTrio } from './components/AgentTrio';
import { ErrorState } from './components/ErrorState';
import { EventForm } from './components/EventForm';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { HowItWorks } from './components/HowItWorks';
import { MissionControl } from './components/MissionControl';
import { PlanView } from './components/PlanView';
import { SavedPlansDialog } from './components/SavedPlansDialog';
import { useAuth } from './hooks/useAuth';
import { usePlanRun } from './hooks/usePlanRun';
import { ApiError, emailPlan, fetchConfig } from './lib/api';
import { EMPTY_FORM, inputToForm, type FormValues } from './lib/example';
import { formatDate, formatINR } from './lib/format';
import { savePlan } from './lib/plans';
import type { ApiConfig, EventInput } from './types';

/** Root component: landing form → live mission control → verified plan. */
export default function App() {
  const { state, start, cancel, reset, loadPlan } = usePlanRun();
  const auth = useAuth();
  const [form, setForm] = useState<FormValues>(EMPTY_FORM);
  const [config, setConfig] = useState<ApiConfig | null>(null);
  const [plansOpen, setPlansOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    fetchConfig()
      .then(setConfig)
      .catch(() => setConfig(null));
  }, []);

  // Move focus to the run heading when a run starts so keyboard and screen
  // reader users land on the live view.
  useEffect(() => {
    if (state.status === 'running' || state.status === 'done') {
      headingRef.current?.focus();
    }
  }, [state.status]);

  const submit = (input: EventInput) => {
    setForm(inputToForm(input));
    window.scrollTo({ top: 0 });
    void start(input);
  };

  const goHome = () => {
    if (state.input) setForm(inputToForm(state.input));
    reset();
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

  const showForm = state.status === 'idle' || (state.status === 'error' && state.fieldErrors);
  const cached = state.events[0]?.type === 'run_started' && state.events[0].cached;

  return (
    <>
      <Header
        user={auth.user}
        authEnabled={auth.enabled}
        authBusy={auth.busy}
        onSignIn={() => void auth.signIn()}
        onSignOut={() => void auth.signOut()}
        onOpenPlans={() => setPlansOpen(true)}
        onHome={goHome}
      />
      <main id="main" className="mx-auto max-w-7xl px-4 pb-10 pt-8 sm:px-6 sm:pt-12">
        {auth.error ? (
          <p
            role="alert"
            className="mb-4 rounded-xl border border-rose-400/40 bg-rose-400/10 p-3 text-sm text-rose-200"
          >
            {auth.error}
          </p>
        ) : null}

        {showForm ? (
          <>
            {state.status === 'error' && state.error ? (
              <p
                role="alert"
                className="mb-6 rounded-xl border border-rose-400/40 bg-rose-400/10 p-3 text-sm text-rose-200"
              >
                {state.error}
              </p>
            ) : null}
            <div className="grid items-start gap-10 lg:grid-cols-2">
              <Hero />
              <EventForm
                values={form}
                onChange={setForm}
                onSubmit={submit}
                serverErrors={state.fieldErrors}
              />
            </div>
            <HowItWorks />
          </>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm text-stone-400">
                  {state.status === 'running'
                    ? 'Mission control · the trio is working'
                    : state.source === 'saved'
                      ? 'Saved plan'
                      : 'Mission control · finished'}
                </p>
                <h1
                  ref={headingRef}
                  tabIndex={-1}
                  className="text-2xl font-bold tracking-tight sm:text-3xl"
                >
                  {state.input?.eventType ?? 'Your event'}
                </h1>
                {state.input ? (
                  <p className="text-sm text-stone-400">
                    {formatDate(state.input.date)} · {state.input.guests} guests ·{' '}
                    {formatINR(state.input.budget)}
                  </p>
                ) : null}
              </div>
              {state.status === 'running' ? (
                <button type="button" className="btn-ghost no-print" onClick={cancel}>
                  Cancel
                </button>
              ) : null}
            </div>

            <div className="no-print space-y-4">
              <AgentTrio events={state.events} running={state.status === 'running'} />
              {state.status === 'done' ? (
                <details className="group card" open={state.source === 'live'}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-2xl px-5 py-4 font-semibold">
                    <span>Watch how the trio built it</span>
                    <span className="text-sm font-normal text-stone-400 group-open:hidden">
                      Show stream &amp; graph ▾
                    </span>
                    <span className="hidden text-sm font-normal text-stone-400 group-open:inline">
                      Hide ▴
                    </span>
                  </summary>
                  <div className="px-4 pb-4">
                    <MissionControl events={state.events} running={false} />
                  </div>
                </details>
              ) : (
                <MissionControl events={state.events} running={state.status === 'running'} />
              )}
            </div>

            {state.status === 'error' ? (
              <ErrorState
                message={state.error ?? 'Something went wrong.'}
                onRetry={state.input ? () => void start(state.input as EventInput) : undefined}
                onEdit={goHome}
              />
            ) : null}

            {state.status === 'done' && state.result ? (
              <PlanView
                plan={state.result}
                cached={Boolean(cached) && state.source === 'live'}
                canSave={auth.enabled}
                emailEnabled={Boolean(config?.emailEnabled)}
                onSave={handleSave}
                onEmail={handleEmail}
                onNewPlan={goHome}
              />
            ) : null}
          </div>
        )}
      </main>
      <Footer model={config?.model} />
      {auth.user ? (
        <SavedPlansDialog
          open={plansOpen}
          uid={auth.user.uid}
          onClose={() => setPlansOpen(false)}
          onOpenPlan={loadPlan}
        />
      ) : null}
    </>
  );
}
