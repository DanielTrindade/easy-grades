import { beforeEach, describe, expect, it, vi } from 'vitest';

const kv = vi.hoisted(() => new Map<string, unknown>());

vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async (key: string) => kv.get(key),
  set: async (key: string, value: unknown) => {
    kv.set(key, value);
  },
  del: async (key: string) => {
    kv.delete(key);
  },
}));

import { setPersistence } from '@/lib/storage';
import { clearPlan, loadPlan, savePlan } from './plan-storage';
import type { PlanningState } from './planning-state';

const plan: PlanningState = {
  current: { ICC006: 9 },
  next: { ICC150: 8.5 },
  countInProgress: false,
};
const KEY = 'IE17:2025/2';
const SAVED_AT = '2026-10-12T10:00:00.000Z';

describe('plan storage', () => {
  beforeEach(() => {
    kv.clear();
    setPersistence(true);
  });

  it('restores the plan of the same course and version across updates', async () => {
    await savePlan(KEY, plan);
    expect(await loadPlan(KEY, '2026-12-17T09:00:00.000Z')).toEqual(plan);
  });

  it('ignores a plan saved for another course or version', async () => {
    await savePlan(KEY, plan);
    expect(await loadPlan('IE17:2026/1', SAVED_AT)).toBeNull();
  });

  it('migrates a plan saved by the previous version for the dataset it belonged to', async () => {
    kv.set('planning-plan', { version: 1, savedAt: SAVED_AT, ...plan });
    expect(await loadPlan(KEY, SAVED_AT)).toEqual(plan);
    expect(await loadPlan(KEY, '2026-12-17T09:00:00.000Z')).toEqual(plan);
    expect(kv.get('planning-plan')).toMatchObject({ version: 2, datasetKey: KEY });
  });

  it('drops an old plan that belonged to another upload', async () => {
    kv.set('planning-plan', { version: 1, savedAt: 'another', ...plan });
    expect(await loadPlan(KEY, SAVED_AT)).toBeNull();
  });

  it('discards stored values that do not match the schema', async () => {
    kv.set('planning-plan', { version: 2, datasetKey: KEY, countInProgress: true, current: { ICC006: 99 }, next: {} });
    expect(await loadPlan(KEY, SAVED_AT)).toBeNull();
  });

  it('writes nothing while persistence is off', async () => {
    await savePlan(KEY, plan);
    setPersistence(false);
    expect(await loadPlan(KEY, SAVED_AT)).toBeNull();
    const draft = { ...plan, countInProgress: true };
    await savePlan(KEY, draft);
    expect(await loadPlan(KEY, SAVED_AT)).toEqual(draft);
    setPersistence(true);
    expect(await loadPlan(KEY, SAVED_AT)).toEqual(plan);
  });

  it('forgets the plan when the data is cleared', async () => {
    await savePlan(KEY, plan);
    await clearPlan();
    expect(await loadPlan(KEY, SAVED_AT)).toBeNull();
  });
});
