import type { EventInput } from './schemas/input.js';
import type { Readiness } from './validators/readiness.js';
import type {
  BudgetItem,
  ChecklistItem,
  Risk,
  ScheduleItem,
  Section,
  Step,
} from './schemas/plan.js';

/** The five deterministic checks Devil's Advocate runs in code. */
export type CheckName = 'graph' | 'budget' | 'schedule' | 'perGuest' | 'checklist';

/** A problem found by a deterministic validator. `error` blocks "Verified". */
export interface Issue {
  code: string;
  check: CheckName;
  section: Section | 'graph';
  severity: 'error' | 'warning';
  message: string;
}

export interface CheckResult {
  check: CheckName;
  label: string;
  passed: boolean;
  issues: Issue[];
}

export interface PlanDraft {
  schedule: ScheduleItem[];
  budget: BudgetItem[];
  checklist: ChecklistItem[];
}

/** One line of the audit trail: what was caught, by whom, and how it ended. */
export interface AuditEntry {
  round: number;
  section: Section | 'graph' | 'general';
  source: 'validator' | 'ai_review';
  code: string;
  issue: string;
  status: 'fixed' | 'unresolved' | 'noted';
  fix?: string;
}

export interface PlanResult extends PlanDraft {
  input: EventInput;
  summary: string;
  steps: Step[];
  constraints: string[];
  risks: Risk[];
  checks: CheckResult[];
  audit: AuditEntry[];
  verified: boolean;
  rounds: number;
  model: string;
  /** 'rules' when the deterministic fallback built the plan (no AI was reachable). */
  source?: 'ai' | 'rules';
  generatedAt: string;
  durationMs: number;
  /** Deterministic 0–100 readiness score (see validators/readiness.ts). */
  readiness?: Readiness;
  /** What the run cost: AI calls, models, tokens, time, issues caught. */
  receipt?: RunReceipt;
}

/** Efficiency made visible: what one planning run actually used. */
export interface RunReceipt {
  aiCalls: number;
  models: string[];
  tokens: number;
  durationMs: number;
  issuesCaught: number;
  rounds: number;
}

export type AgentName = 'mastermind' | 'workhorse' | 'devils_advocate' | 'system';

interface BaseEvent {
  /** Sequence number within the run (0, 1, 2…). */
  seq: number;
  /** Milliseconds since the run started. */
  t: number;
  agent: AgentName;
  /** Human-readable line for the live timeline. */
  message: string;
}

/**
 * Every Server-Sent Event the planner emits. The client rebuilds the agent
 * timeline and the growing task graph purely from this ordered list.
 */
export type StreamEvent = BaseEvent &
  (
    | { type: 'run_started'; cached: boolean; recorded?: boolean }
    | { type: 'agent_thinking' }
    | { type: 'graph_created'; steps: Step[]; constraints: string[]; summary: string }
    | { type: 'step_started'; stepId: string }
    | { type: 'step_completed'; stepId: string; section: Section; itemCount: number }
    | {
        type: 'review_completed';
        round: number;
        passed: boolean;
        issues: Issue[];
        risks: Risk[];
        sendBack: Section[];
      }
    | { type: 'revision_started'; round: number; section: Section; feedback: string[] }
    | { type: 'revision_completed'; round: number; section: Section; changes: string }
    | { type: 'run_completed'; result: PlanResult }
    | { type: 'run_failed'; error: string; rateLimited?: boolean }
  );

export type StreamEventType = StreamEvent['type'];

/** Distributive Omit so each union member keeps its own fields. */
export type NewEvent = StreamEvent extends infer E
  ? E extends StreamEvent
    ? Omit<E, 'seq' | 't'>
    : never
  : never;
