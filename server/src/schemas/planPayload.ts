import { z } from 'zod';
import { budgetItemSchema, checklistItemSchema, scheduleItemSchema } from './plan.js';

/**
 * A finished plan as the browser sends it back (to email it or stress-test it).
 * Only the fields those features need are accepted; everything else is stripped.
 */
export const planPayloadSchema = z.object({
  summary: z.string().max(300),
  verified: z.boolean(),
  input: z.object({
    eventType: z.string().max(80),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    budget: z.number().positive(),
    guests: z.number().int().positive(),
    city: z.string().max(60).optional(),
    startTime: z.string().max(5).optional(),
    endTime: z.string().max(5).optional(),
    notes: z.string().max(300).optional(),
  }),
  schedule: z.array(scheduleItemSchema).max(40),
  budget: z.array(budgetItemSchema).max(40),
  checklist: z.array(checklistItemSchema).max(60),
});

export type PlanPayload = z.infer<typeof planPayloadSchema>;
