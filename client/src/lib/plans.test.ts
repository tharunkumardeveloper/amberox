import { describe, expect, it } from 'vitest';
import { deletePlan, listPlans, MAX_SAVED_PLANS, PLANS_KEY, savePlan } from './plans';
import type { PlanResult } from '../types';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
}

const plan = (eventType: string) =>
  ({ input: { eventType, date: '2027-01-08' }, verified: true }) as unknown as PlanResult;

describe('saved plans (on-device)', () => {
  it('saves newest first, lists, deletes, caps the list and survives corrupted storage', async () => {
    const storage = new MemoryStorage();
    const first = await savePlan(plan('Tech fest'), storage);
    await savePlan(plan('Birthday'), storage);
    let saved = await listPlans(storage);
    expect(saved.map((p) => p.eventType)).toEqual(['Birthday', 'Tech fest']);
    expect(saved[0].createdAt).toBeInstanceOf(Date);

    await deletePlan(first, storage);
    saved = await listPlans(storage);
    expect(saved.map((p) => p.eventType)).toEqual(['Birthday']);

    for (let i = 0; i < MAX_SAVED_PLANS + 5; i++) await savePlan(plan(`Event ${i}`), storage);
    expect(await listPlans(storage)).toHaveLength(MAX_SAVED_PLANS);

    storage.setItem(PLANS_KEY, '{not json');
    expect(await listPlans(storage)).toEqual([]);
  });
});
