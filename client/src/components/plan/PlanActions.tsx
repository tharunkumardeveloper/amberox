/*
 * How might we make the plan ready to use, not just ready to read?
 * → One row of actions: copy, print/PDF, calendar (.ics), save on this
 *   device, and email + Google Calendar through the n8n workflow.
 */
import { useState } from 'react';
import { ActionIcon, type ActionIconName } from './ActionIcon';
import { buildAgendaMessage, whatsappLink } from '../../lib/whatsapp';
import { useToast } from '../../hooks/useToast';
import { downloadIcs } from '../../lib/ics';
import { planToText } from '../../lib/planText';
import type { PlanResult } from '../../types';

const ACTION =
  'inline-flex min-h-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 text-[11px] sm:px-2.5 font-medium text-stone-200 hover:bg-stone-800 sm:flex-row sm:gap-1.5 sm:text-sm lg:min-h-9';

interface ActionButtonProps {
  icon: ActionIconName;
  label: string;
  /** Shorter label for phones. */
  short?: string;
  onClick: () => void;
  disabled?: boolean;
  expanded?: boolean;
}

function Label({ full, short }: { full: string; short?: string }) {
  if (!short) return <span>{full}</span>;
  return (
    <>
      <span className="sm:hidden">{short}</span>
      <span className="hidden sm:inline">{full}</span>
    </>
  );
}

function ActionButton({ icon, label, short, onClick, disabled, expanded }: ActionButtonProps) {
  return (
    <button
      type="button"
      className={ACTION}
      onClick={onClick}
      disabled={disabled}
      aria-expanded={expanded}
    >
      <ActionIcon name={icon} />
      <Label full={label} short={short} />
    </button>
  );
}

interface PlanActionsProps {
  plan: PlanResult;
  emailEnabled: boolean;
  onSave: () => Promise<string>;
  onEmail: (email: string) => Promise<string>;
  onNewPlan: () => void;
}

function EmailForm({ onSend, busy }: { onSend: (email: string) => void; busy: boolean }) {
  const [email, setEmail] = useState('');
  return (
    <form
      id="email-form"
      className="no-print mt-2 flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSend(email);
      }}
    >
      <div className="min-w-[12rem] flex-1">
        <label htmlFor="email-to" className="mb-1 block text-sm text-stone-300">
          Email the plan + add it to Google Calendar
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
      <button type="submit" className="btn-primary min-h-11" disabled={busy}>
        {busy ? 'Sending…' : 'Send'}
      </button>
    </form>
  );
}

/** A light shape check (the server validates properly): one @, a dot after it, no spaces. */
function isEmail(value: string): boolean {
  const at = value.indexOf('@');
  const dot = value.lastIndexOf('.');
  return (
    !/\s/.test(value) &&
    at > 0 &&
    at === value.lastIndexOf('@') &&
    dot > at + 1 &&
    dot < value.length - 1
  );
}

/** Copy, print, .ics, save, email and "plan another". */
export function PlanActions({ plan, emailEnabled, onSave, onEmail, onNewPlan }: PlanActionsProps) {
  const { toast, say } = useToast();
  const [busy, setBusy] = useState<'save' | 'email' | null>(null);
  const [showEmail, setShowEmail] = useState(false);

  const copy = () =>
    navigator.clipboard.writeText(planToText(plan)).then(
      () => say('Plan copied to clipboard.'),
      () => say('Copy failed: your browser blocked clipboard access.'),
    );
  const run = async (kind: 'save' | 'email', task: () => Promise<string>) => {
    setBusy(kind);
    say(await task());
    setBusy(null);
  };
  const send = (email: string) => {
    if (!isEmail(email)) say('Enter a valid email address.');
    else void run('email', () => onEmail(email));
  };

  const agenda = whatsappLink(buildAgendaMessage(plan.input, plan.schedule));
  return (
    <div className="no-print fixed inset-x-3 bottom-[4.75rem] z-30 rounded-2xl border border-stone-700 bg-stone-900/95 p-1.5 shadow-2xl backdrop-blur lg:static lg:inset-auto lg:z-auto lg:mb-3 lg:bg-stone-900/60 lg:shadow-none">
      <div
        className="flex items-center gap-0.5 overflow-x-auto sm:gap-1"
        aria-label="Plan actions"
        role="group"
      >
        <ActionButton icon="copy" label="Copy" onClick={() => void copy()} />
        <ActionButton icon="print" label="Print / PDF" short="PDF" onClick={() => window.print()} />
        <ActionButton
          icon="calendar"
          label="Calendar (.ics)"
          short=".ics"
          onClick={() => downloadIcs(plan)}
        />
        <a
          className={`${ACTION} text-emerald-300`}
          href={agenda}
          target="_blank"
          rel="noopener noreferrer"
        >
          <ActionIcon name="whatsapp" />
          <Label full="WhatsApp agenda" short="WhatsApp" />
        </a>
        <ActionButton
          icon="save"
          label={busy === 'save' ? 'Saving…' : 'Save'}
          onClick={() => void run('save', onSave)}
          disabled={busy === 'save'}
        />
        {emailEnabled ? (
          <ActionButton
            icon="mail"
            label="Email"
            onClick={() => setShowEmail((v) => !v)}
            expanded={showEmail}
          />
        ) : null}
        <button
          type="button"
          className="btn-primary ml-auto inline-flex min-h-11 shrink-0 items-center gap-1 px-2.5 sm:gap-1.5 sm:px-3 text-sm lg:min-h-9"
          onClick={onNewPlan}
        >
          <ActionIcon name="plus" />
          <Label full="Plan another" short="New" />
        </button>
      </div>
      {emailEnabled && showEmail ? <EmailForm onSend={send} busy={busy === 'email'} /> : null}
      <p
        className={`pointer-events-none fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-full border border-amber-400/40 bg-stone-900/95 px-4 py-2 text-sm text-amber-200 shadow-xl transition-opacity lg:bottom-6 ${toast ? 'opacity-100' : 'opacity-0'}`}
        role="status"
        aria-live="polite"
      >
        {toast}
      </p>
    </div>
  );
}
