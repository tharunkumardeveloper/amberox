import { z } from 'zod';
import { cleanText } from './input.js';

/** Fields of the event brief the concierge can fill from conversation. */
export const BRIEF_FIELDS = [
  'eventType',
  'date',
  'endDate',
  'budget',
  'guests',
  'city',
  'startTime',
  'endTime',
  'notes',
] as const;
export type BriefField = (typeof BRIEF_FIELDS)[number];
export const REQUIRED_FIELDS = ['eventType', 'date', 'budget', 'guests'] as const;

/** A partially filled brief; every present field has passed the event-input validator. */
export type BriefDraft = Partial<{
  eventType: string;
  date: string;
  endDate: string;
  budget: number;
  guests: number;
  city: string;
  startTime: string;
  endTime: string;
  notes: string;
}>;

const message = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().transform(cleanText).pipe(z.string().min(1).max(600)),
});

/** Body of POST /api/intake. The brief is re-validated field by field on the server. */
export const intakeRequestSchema = z
  .object({
    messages: z.array(message).min(1).max(16),
    brief: z.record(z.string(), z.unknown()).default({}),
  })
  .strict()
  .refine((body) => body.messages.at(-1)?.role === 'user', {
    message: 'The last message must come from the user',
    path: ['messages'],
  });
export type IntakeRequest = z.infer<typeof intakeRequestSchema>;

/** What the concierge model must return: a reply plus field updates (null = unchanged). */
export const conciergeOutputSchema = z.object({
  reply: z.string().trim().min(1).max(500),
  updates: z.object({
    eventType: z.string().nullable(),
    date: z.string().nullable(),
    endDate: z.string().nullable().optional(),
    budget: z.number().nullable(),
    guests: z.number().nullable(),
    city: z.string().nullable(),
    startTime: z.string().nullable(),
    endTime: z.string().nullable(),
    notes: z.string().nullable(),
  }),
  suggestions: z.array(z.string().trim().min(1).max(60)).max(3),
});
export type ConciergeOutput = z.infer<typeof conciergeOutputSchema>;

export interface IntakeResponse {
  reply: string;
  brief: BriefDraft;
  missing: (typeof REQUIRED_FIELDS)[number][];
  ready: boolean;
  suggestions: string[];
  changed: BriefField[];
}
