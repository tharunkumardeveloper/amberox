import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  editPlanRequest,
  fetchConfig,
  intake,
  streamExample,
  stressTestPlan,
} from './api';
import { planToText } from './planText';
import type { PlanResult, StreamEvent } from '../types';

const plan = {
  input: {
    eventType: 'Tech fest',
    date: '2027-01-08',
    budget: 50000,
    guests: 200,
    city: 'Chennai',
  },
  summary: 'A fest.',
  verified: true,
  schedule: [{ time_start: '09:00', time_end: '10:00', activity: 'Welcome', owner: 'Host' }],
  budget: [{ category: 'Food', amount: 40000, notes: 'Lunch' }],
  checklist: [{ task: 'Book venue', due: 'T-30d', priority: 'high' }],
  risks: [
    { section: 'general', severity: 'medium', issue: 'Rain', suggestion: 'Tent', blocking: false },
  ],
  audit: [],
  checks: [],
  steps: [],
  rounds: 0,
} as unknown as PlanResult;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('api client', () => {
  it('returns parsed JSON on success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(200, { chatEnabled: true })));
    expect(await fetchConfig()).toEqual({ chatEnabled: true });
  });

  it('turns server errors into ApiError with the server message and field errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json(400, { error: 'Bad', fieldErrors: { budget: ['>0'] } })),
    );
    const error = await editPlanRequest(plan, 'Move lunch').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, message: 'Bad', fieldErrors: { budget: ['>0'] } });
  });

  it.each([
    [429, /Too many/],
    [503, /having trouble/],
    [404, /not accepted/],
  ])('falls back to a friendly message for a non-JSON %i', async (status, message) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('oops', { status })));
    await expect(stressTestPlan(plan)).rejects.toThrow(message);
  });

  it('reports an unreachable server as status 0', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network')));
    await expect(intake([], {})).rejects.toMatchObject({ status: 0 });
  });

  it('streams SSE events from the recorded run', async () => {
    const frame = (e: object) => `data: ${JSON.stringify(e)}\n\n`;
    const body =
      frame({ type: 'run_started', id: 1 }) +
      ': heartbeat\n\n' +
      frame({ type: 'run_completed', id: 2 });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status: 200 })));
    const events: StreamEvent[] = [];
    await streamExample((e) => events.push(e), new AbortController().signal);
    expect(events.map((e) => e.type)).toEqual(['run_started', 'run_completed']);
  });
});

describe('planToText (clipboard copy)', () => {
  it('includes every section, the status and the risks', () => {
    const text = planToText(plan);
    for (const part of [
      'AMBEROX PLAN: Tech fest',
      'Verified ✓',
      'SCHEDULE',
      '09:00–10:00  Welcome (Host)',
      'BUDGET',
      'Food',
      'CHECKLIST',
      '[ ] Book venue',
      'RISKS',
      'Rain → Tent',
    ]) {
      expect(text).toContain(part);
    }
  });
});
