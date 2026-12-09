import type { PlanResult } from '../types';

/**
 * "My plans" is stored on this device (localStorage): no account, no
 * server, no cost, and plans never leave the user's browser. Capped so the
 * store stays small; corrupted entries are ignored rather than crashing.
 */

/** A saved plan as listed in "My plans". */
export interface SavedPlan {
  id: string;
  title: string;
  eventType: string;
  date: string;
  verified: boolean;
  createdAt: Date | null;
  plan: PlanResult;
}

interface StoredPlan extends Omit<SavedPlan, 'createdAt'> {
  createdAt: string;
}

export const PLANS_KEY = 'amberox.plans.v1';
export const MAX_SAVED_PLANS = 20;

function read(storage: Storage): StoredPlan[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(PLANS_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter(
          (p): p is StoredPlan =>
            typeof p === 'object' && p !== null && typeof p.id === 'string' && 'plan' in p,
        )
      : [];
  } catch {
    return [];
  }
}

function write(storage: Storage, plans: StoredPlan[]) {
  storage.setItem(PLANS_KEY, JSON.stringify(plans.slice(0, MAX_SAVED_PLANS)));
}

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;

/** Saves a plan (newest first) and returns its id. */
export async function savePlan(plan: PlanResult, storage: Storage = localStorage): Promise<string> {
  const id = newId();
  const entry: StoredPlan = {
    id,
    title: `${plan.input.eventType} · ${plan.input.date}`.slice(0, 120),
    eventType: plan.input.eventType,
    date: plan.input.date,
    verified: plan.verified,
    createdAt: new Date().toISOString(),
    plan,
  };
  write(storage, [entry, ...read(storage)]);
  return id;
}

/** Lists saved plans, newest first. */
export async function listPlans(storage: Storage = localStorage): Promise<SavedPlan[]> {
  return read(storage).map((p) => ({
    ...p,
    createdAt: Number.isNaN(Date.parse(p.createdAt)) ? null : new Date(p.createdAt),
  }));
}

/** Deletes one saved plan. */
export async function deletePlan(id: string, storage: Storage = localStorage): Promise<void> {
  write(
    storage,
    read(storage).filter((p) => p.id !== id),
  );
}
