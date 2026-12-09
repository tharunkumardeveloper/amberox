/**
 * Client-side mirror of the server contract (server/src/types.ts and
 * server/src/schemas/*.ts). Kept as a plain copy instead of a shared package so
 * the client deploys to Vercel as a standalone Vite app.
 */

export type Section = 'schedule' | 'budget' | 'checklist';
export type Priority = 'high' | 'medium' | 'low';

export interface EventInput {
  eventType: string;
  date: string;
  /** Last day for a multi-day event; absent for a single-day event. */
  endDate?: string;
  budget: number;
  guests: number;
  city?: string;
  startTime?: string;
  endTime?: string;
  notes?: string;
}

export interface Step {
  id: string;
  title: string;
  description: string;
  dependsOn: string[];
  assignedTo: 'workhorse';
  output: Section;
}

export interface ScheduleItem {
  time_start: string;
  time_end: string;
  activity: string;
  owner: string;
}

export interface BudgetItem {
  category: string;
  amount: number;
  notes: string;
}

export interface ChecklistItem {
  task: string;
  /** Relative due label, e.g. "T-14d" = 14 days before the event. */
  due: string;
  priority: Priority;
}

export interface Risk {
  section: Section | 'general';
  severity: Priority;
  issue: string;
  suggestion: string;
  blocking: boolean;
}

export type CheckName = 'graph' | 'budget' | 'schedule' | 'perGuest' | 'checklist';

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

export interface AuditEntry {
  round: number;
  section: Section | 'graph' | 'general';
  source: 'validator' | 'ai_review';
  code: string;
  issue: string;
  status: 'fixed' | 'unresolved' | 'noted';
  fix?: string;
}

export interface PlanResult {
  input: EventInput;
  summary: string;
  steps: Step[];
  constraints: string[];
  schedule: ScheduleItem[];
  budget: BudgetItem[];
  checklist: ChecklistItem[];
  risks: Risk[];
  checks: CheckResult[];
  audit: AuditEntry[];
  verified: boolean;
  rounds: number;
  model: string;
  /** 'rules' when the server's rule-based fallback built the plan (no AI reachable). */
  source?: 'ai' | 'rules';
  generatedAt: string;
  durationMs: number;
  /** Deterministic 0–100 readiness score computed by the server's validators. */
  readiness?: Readiness;
  /** What the run used: AI calls, models, tokens, time and issues caught. */
  receipt?: RunReceipt;
}

/** Mirrors server/src/validators/readiness.ts. */
export interface Readiness {
  score: number;
  label: 'Ready to use' | 'Nearly ready' | 'Needs work';
  deductions: { reason: string; points: number }[];
}

/** Mirrors server/src/types.ts RunReceipt. */
export interface RunReceipt {
  aiCalls: number;
  models: string[];
  tokens: number;
  durationMs: number;
  issuesCaught: number;
  rounds: number;
}

/** Mirrors server/src/validators/stress.ts. */
export interface StressScenario {
  id: 'vendor_cancels' | 'more_guests' | 'rain' | 'late_start';
  title: string;
  passed: boolean;
  detail: string;
  mitigation?: string;
}

export interface StressReport {
  resilience: number;
  scenarios: StressScenario[];
  mitigationSource?: 'ai' | 'rules';
}

export type AgentName = 'mastermind' | 'workhorse' | 'devils_advocate' | 'system';

interface BaseEvent {
  seq: number;
  t: number;
  agent: AgentName;
  message: string;
}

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

export interface ApiConfig {
  emailEnabled: boolean;
  /** True when the Groq-powered concierge (POST /api/intake) is available. */
  chatEnabled?: boolean;
  model: string;
  /** The brief behind the free recorded example run (GET /api/plan/example). */
  exampleInput?: EventInput;
}

/** A partially filled event brief, as the concierge understands it so far. */
export interface BriefDraft {
  eventType?: string;
  date?: string;
  endDate?: string;
  budget?: number;
  guests?: number;
  city?: string;
  startTime?: string;
  endTime?: string;
  notes?: string;
}

export type BriefField = keyof BriefDraft;
export type RequiredBriefField = 'eventType' | 'date' | 'budget' | 'guests';

export interface IntakeMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** Reply from POST /api/intake. */
export interface IntakeResponse {
  reply: string;
  brief: BriefDraft;
  missing: RequiredBriefField[];
  ready: boolean;
  suggestions: string[];
  /** Fields this turn changed (the UI flashes them). */
  changed: BriefField[];
}

/** Result of an edit in the organiser's own words (POST /api/edit). */
export interface EditResult {
  schedule: ScheduleItem[];
  budget: BudgetItem[];
  checklist: ChecklistItem[];
  checks: CheckResult[];
  verified: boolean;
  readiness: Readiness;
  changes: { section: Section; changes: string }[];
}
