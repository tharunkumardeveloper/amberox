import type { PlanResult, Step, StreamEvent } from '../types';

/** Test fixtures shared by the lib tests. */
export const STEPS: Step[] = [
  {
    id: 's1',
    title: 'Book venue',
    description: 'Find a hall',
    dependsOn: [],
    assignedTo: 'workhorse',
    output: 'budget',
  },
  {
    id: 's2',
    title: 'Draft schedule',
    description: 'Plan the day',
    dependsOn: ['s1'],
    assignedTo: 'workhorse',
    output: 'schedule',
  },
  {
    id: 's3',
    title: 'Build checklist',
    description: 'Tasks',
    dependsOn: ['s1'],
    assignedTo: 'workhorse',
    output: 'checklist',
  },
];

export const PLAN: PlanResult = {
  input: {
    eventType: 'Tech fest',
    date: '2026-12-20',
    budget: 50000,
    guests: 200,
    city: 'Chennai, TN',
  },
  summary: 'A one-day fest; with workshops',
  steps: STEPS,
  constraints: ['Stay within ₹50,000'],
  schedule: [
    { time_start: '09:00', time_end: '10:00', activity: 'Registration', owner: 'Volunteers' },
    { time_start: '10:00', time_end: '13:00', activity: 'Hackathon kickoff', owner: 'Tech team' },
  ],
  budget: [{ category: 'Food', amount: 30000, notes: 'Lunch' }],
  checklist: [{ task: 'Book the venue', due: 'T-30d', priority: 'high' }],
  risks: [],
  checks: [],
  audit: [],
  verified: true,
  rounds: 1,
  model: 'gemini',
  generatedAt: '2026-12-09T05:00:00.000Z',
  durationMs: 21000,
};

let seq = 0;
/** Builds a stream event with auto-incrementing seq/t. */
export function ev(event: Record<string, unknown>): StreamEvent {
  seq += 1;
  return { seq, t: seq * 100, agent: 'system', message: '', ...event } as StreamEvent;
}
