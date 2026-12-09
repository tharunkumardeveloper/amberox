/*
 * How might we make the plan ready to use, not just ready to read?
 * → One row of actions: copy, print/PDF, calendar (.ics), save on this
 *   device, and email + Google Calendar through the n8n workflow.
 */
import { useState } from 'react';
import { buildAgendaMessage, whatsappLink } from '../../lib/whatsapp';
import { useToast } from '../../hooks/useToast';
import { downloadIcs } from '../../lib/ics';
import { planToText } from '../../lib/planText';
import type { PlanResult } from '../../types';

const ACTION = 'btn-ghost min-h-11 px-3 py-1.5 lg:min-h-9';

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
      className="no-print mt-3 flex flex-wrap items-end gap-2"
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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) say('Enter a valid email address.');
    else void run('email', () => onEmail(email));
  };

  return (
    <div className="panel no-print p-3">
      <div className="flex flex-wrap gap-2" aria-label="Plan actions" role="group">
        <button type="button" className={ACTION} onClick={() => void copy()}>
          Copy
        </button>
        <button type="button" className={ACTION} onClick={() => window.print()}>
          Print / PDF
        </button>
        <button type="button" className={ACTION} onClick={() => downloadIcs(plan)}>
          .ics
        </button>
        <a
          className={ACTION}
          href={whatsappLink(buildAgendaMessage(plan.input, plan.schedule))}
          target="_blank"
          rel="noopener noreferrer"
        >
          Agenda on WhatsApp
        </a>
        <button
          type="button"
          className={ACTION}
          onClick={() => void run('save', onSave)}
          disabled={busy === 'save'}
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
          className="btn-primary ml-auto min-h-11 px-3 py-1.5 lg:min-h-9"
          onClick={onNewPlan}
        >
          Plan another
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
