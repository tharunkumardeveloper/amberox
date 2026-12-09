import { callAgentJson } from '../lib/agentJson.js';
import type { LlmClient } from '../lib/llm.js';
import { buildConciergePrompt, CONCIERGE_SYSTEM } from '../prompts/concierge.js';
import {
  BRIEF_FIELDS,
  conciergeOutputSchema,
  REQUIRED_FIELDS,
  type BriefDraft,
  type BriefField,
  type ConciergeOutput,
  type IntakeRequest,
  type IntakeResponse,
} from '../schemas/intake.js';
import { makeEventInputSchema } from '../schemas/input.js';

const FIELD_NAMES: Record<BriefField, string> = {
  eventType: 'event type',
  date: 'date',
  endDate: 'end date',
  budget: 'budget',
  guests: 'guest count',
  city: 'city',
  startTime: 'start time',
  endTime: 'end time',
  notes: 'notes',
};

const isBlank = (value: unknown) => value === undefined || value === null || value === '';

const endsBeforeStart = (brief: Record<string, unknown>) =>
  !brief.endDate &&
  Boolean(brief.startTime && brief.endTime) &&
  String(brief.endTime) <= String(brief.startTime);

/**
 * Keeps only values that pass the same validators as the event form, so the
 * model can never put an invalid or malicious value into the brief.
 */
export function sanitizeBrief(
  raw: Record<string, unknown>,
  today: () => string,
): { brief: BriefDraft; rejected: BriefField[] } {
  const shape = makeEventInputSchema(today).shape;
  const brief: Record<string, unknown> = {};
  const rejected: BriefField[] = [];
  for (const field of BRIEF_FIELDS) {
    if (isBlank(raw[field])) continue;
    const parsed = shape[field].safeParse(raw[field]);
    if (parsed.success && !isBlank(parsed.data)) brief[field] = parsed.data;
    else rejected.push(field);
  }
  if (endsBeforeStart(brief)) {
    delete brief.endTime;
    rejected.push('endTime');
  }
  return { brief: brief as BriefDraft, rejected };
}

/**
 * Merges the model's updates into the current brief (validated field by
 * field) and works out what is still missing.
 */
export function mergeIntake(
  current: BriefDraft,
  output: ConciergeOutput,
  today: () => string,
): IntakeResponse {
  const updates = Object.fromEntries(
    Object.entries(output.updates).filter(([, v]) => v !== null),
  ) as Record<string, unknown>;
  const accepted = sanitizeBrief(updates, today);
  const brief: BriefDraft = { ...current, ...accepted.brief };
  const changed = BRIEF_FIELDS.filter(
    (f) => f in accepted.brief && accepted.brief[f] !== current[f],
  );
  const missing = REQUIRED_FIELDS.filter((f) => brief[f] === undefined);
  const ready = makeEventInputSchema(today).safeParse(brief).success;

  let reply = output.reply;
  if (accepted.rejected.length > 0) {
    const names = accepted.rejected.map((f) => FIELD_NAMES[f]).join(', ');
    reply += ` (I couldn't use the ${names} as given; please check it. Dates must be today or later, guests 1–5000, times HH:MM.)`;
  }
  return { reply, brief, missing, ready, suggestions: output.suggestions, changed };
}

/** One concierge turn: ask the fast model, then validate and merge its updates. */
export async function runIntake(
  llm: LlmClient,
  request: IntakeRequest,
  today: () => string,
): Promise<IntakeResponse> {
  const current = sanitizeBrief(request.brief, today).brief;
  const output = await callAgentJson({
    agent: 'Concierge',
    llm,
    system: CONCIERGE_SYSTEM,
    prompt: buildConciergePrompt(request.messages, current, today()),
    schema: conciergeOutputSchema,
    temperature: 0.2,
    tier: 'chat',
  });
  return mergeIntake(current, output, today);
}
