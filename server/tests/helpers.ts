import type { LlmClient, LlmRequest } from '../src/lib/llm.js';
import type { EventInput } from '../src/schemas/input.js';

export const TODAY = '2026-12-09';

export const baseInput: EventInput = {
  eventType: 'College tech fest',
  date: '2027-01-08',
  budget: 50_000,
  guests: 200,
  city: 'Chennai',
  startTime: '09:00',
  endTime: '18:00',
  notes: 'Hackathon and workshops',
};

export const goodSchedule = [
  { time_start: '09:00', time_end: '10:00', activity: 'Registration', owner: 'Volunteers' },
  { time_start: '10:00', time_end: '13:00', activity: 'Hackathon', owner: 'Tech lead' },
  { time_start: '13:00', time_end: '14:00', activity: 'Lunch', owner: 'Caterer' },
  { time_start: '14:00', time_end: '17:30', activity: 'Workshops & demos', owner: 'Host' },
];

export const goodBudget = [
  { category: 'Venue', amount: 10_000, notes: 'Auditorium' },
  { category: 'Food & refreshments', amount: 24_000, notes: '₹120/guest' },
  { category: 'Prizes', amount: 10_000, notes: '' },
  { category: 'Contingency', amount: 4_000, notes: '8%' },
];

export const goodChecklist = [
  { task: 'Book the venue', due: 'T-25d', priority: 'high' as const },
  { task: 'Confirm caterer and menu', due: 'T-10d', priority: 'high' as const },
  { task: 'Open registration and send invitations', due: 'T-20d', priority: 'high' as const },
  { task: 'Get permission from principal', due: 'T-28d', priority: 'high' as const },
  { task: 'Brief volunteers and security', due: 'T-2d', priority: 'medium' as const },
  { task: 'Arrange a first aid kit and medical contact', due: 'T-3d', priority: 'high' as const },
  { task: 'Sound and mic check on stage', due: 'T-1d', priority: 'medium' as const },
];

type Responder = (request: LlmRequest, callIndex: number) => unknown;

/**
 * Scripted fake LLM. The responder decides what to return based on which
 * agent is calling (system prompt) and what it is asked (user prompt).
 */
export function fakeLlm(responder: Responder): LlmClient & { calls: LlmRequest[] } {
  const calls: LlmRequest[] = [];
  return {
    model: 'fake-flash',
    calls,
    async generateJson(request) {
      calls.push(request);
      const value = responder(request, calls.length - 1);
      request.onUsage?.({ model: 'fake-flash', tokens: 100 });
      return typeof value === 'string' ? value : JSON.stringify(value);
    },
  };
}

export const isAgent = (req: LlmRequest, name: 'Mastermind' | 'Workhorse' | "Devil's Advocate") =>
  req.system.includes(`You are ${name}`);

export const mastermindAnswer = {
  summary: 'Agenda first, then money, then prep.',
  steps: [
    {
      id: 's1',
      title: 'Agenda',
      description: 'Timed run of show',
      dependsOn: [],
      assignedTo: 'workhorse',
      output: 'schedule',
    },
    {
      id: 's2',
      title: 'Budget',
      description: 'Split ₹50,000',
      dependsOn: ['s1'],
      assignedTo: 'workhorse',
      output: 'budget',
    },
    {
      id: 's3',
      title: 'Checklist',
      description: 'Prep tasks',
      dependsOn: ['s1'],
      assignedTo: 'workhorse',
      output: 'checklist',
    },
  ],
  constraints: ['Spend ≤ ₹50,000', 'Between 09:00 and 18:00'],
};
