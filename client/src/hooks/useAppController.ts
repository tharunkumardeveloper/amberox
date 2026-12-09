import { useEffect, useState } from 'react';
import { useConcierge } from './useConcierge';
import { usePlanRun, type PlanRunState } from './usePlanRun';
import { ApiError, emailPlan, fetchConfig } from '../lib/api';
import { mergeDraft } from '../lib/brief';
import { EMPTY_FORM, inputToForm, validateForm, type FormValues } from '../lib/example';
import { savePlan } from '../lib/plans';
import type { ApiConfig, EventInput, PlanResult } from '../types';

/** One-line summary that replaces a finished run in the thread when a new one starts. */
function summarizeRun(state: PlanRunState): string {
  if (state.status === 'done' && state.result) {
    return `Earlier plan · ${state.result.input.eventType} · ${state.result.verified ? 'Verified ✓' : 'Needs attention'}`;
  }
  return state.status === 'error' ? 'Earlier run · stopped' : 'Earlier run · cancelled';
}

/** Saves the plan on this device and returns the message to show. */
export async function saveResult(result: PlanResult | null): Promise<string> {
  if (!result) return 'Nothing to save yet.';
  try {
    await savePlan(result);
    return 'Saved to My plans on this device ✓';
  } catch {
    return 'Could not save the plan. Please try again.';
  }
}

/** Emails the plan through the n8n workflow and returns the message to show. */
export async function emailResult(email: string, result: PlanResult | null): Promise<string> {
  if (!result) return 'Nothing to send yet.';
  try {
    await emailPlan(email, result);
    return `Plan sent to ${email} ✓ (and added to Google Calendar)`;
  } catch (error) {
    return error instanceof ApiError
      ? error.message
      : 'Email is unavailable right now. Use Copy or .ics instead.';
  }
}

/** All app state and the actions the layouts wire to buttons. */
export function useAppController() {
  const run = usePlanRun();
  const concierge = useConcierge();
  const [form, setForm] = useState<FormValues>(EMPTY_FORM);
  const [config, setConfig] = useState<ApiConfig | null>(null);
  const [previous, setPrevious] = useState<PlanResult | undefined>();
  const { state } = run;

  useEffect(() => {
    fetchConfig().then(setConfig, () => setConfig(null));
  }, []);

  const runLive = (input: EventInput, before?: PlanResult) => {
    concierge.addRun(state.runId + 1, summarizeRun(state));
    setPrevious(before);
    setForm(inputToForm(input));
    void run.start(input);
  };
  const runRecorded = () => {
    concierge.addRun(state.runId + 1, summarizeRun(state));
    setPrevious(undefined);
    const untouched = Object.values(form).every((v) => v.trim() === '');
    if (config?.exampleInput && untouched) setForm(inputToForm(config.exampleInput));
    void run.startExample(config?.exampleInput ?? null);
  };

  return {
    state,
    concierge,
    config,
    form,
    setForm,
    previous,
    validation: validateForm(form),
    chatEnabled: config ? config.chatEnabled === true : true,
    runLive,
    runRecorded,
    /** "Run it live instead": same brief as the recorded run, through the real agents. */
    runRecordedLive: () => {
      const input = state.result?.input ?? state.input ?? config?.exampleInput;
      if (input) runLive(input);
    },
    /** What-if: re-plan with new numbers and remember the old plan for the diff. */
    replanWith: (input: EventInput) => runLive(input, state.result ?? undefined),
    retry: () => (state.recorded ? runRecorded() : state.input ? runLive(state.input) : undefined),
    run,
    setPrevious,
    /** An edit in the organiser's own words: keep the old plan for the diff, then apply. */
    applyEdit: (patch: Partial<PlanResult>) => {
      setPrevious(state.result ?? undefined);
      run.updateResult(patch);
    },
  };
}

export type AppController = ReturnType<typeof useAppController>;

/** Chat-driven actions: send a message, apply the brief, re-plan, start over. */
export function useChatActions(app: AppController) {
  const { concierge, state, form, setForm, run } = app;
  return {
    send: (text: string, clear: () => void) => {
      if (!app.chatEnabled) {
        concierge.addNote(
          'The concierge is offline right now. Fill in the brief card directly — the planning trio still works.',
          'error',
        );
        return;
      }
      clear();
      void concierge.send(text, {
        form,
        planReady: state.status === 'done',
        apply: (brief) => setForm((current) => mergeDraft(current, brief)),
      });
    },
    replan: (openBrief: () => void) => {
      if (app.validation.input) app.runLive(app.validation.input);
      else {
        concierge.addNote(
          'The brief needs a fix before I can re-plan. Open the brief to check it.',
        );
        openBrief();
      }
    },
    goHome: () => {
      run.reset();
      setForm(EMPTY_FORM);
      app.setPrevious(undefined);
      if (state.status !== 'idle')
        concierge.addNote('Starting fresh — tell me about the next event.');
    },
    cancel: () => {
      run.cancel();
      concierge.addNote('Run cancelled. Your brief is unchanged.');
    },
    editBrief: () => {
      if (state.input) setForm(inputToForm(state.input));
      run.reset();
    },
    openSaved: (plan: PlanResult) => {
      run.loadPlan(plan);
      app.setPrevious(undefined);
      setForm(inputToForm(plan.input));
      concierge.addNote(`Opened your saved plan “${plan.input.eventType}”.`);
    },
  };
}
