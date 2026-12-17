import { del, get, set } from 'idb-keyval';
import { z } from 'zod';
import { db, isPersistent } from '@/lib/storage';
import type { PlanningState } from './planning-state';

/** Bump when the stored shape changes; older records are migrated when possible and ignored otherwise. */
export const PLAN_STORAGE_VERSION = 2;
const KEY = 'planning-plan';

const GradesSchema = z.record(z.string().min(1).max(12), z.number().min(0).max(10));
const PlanFields = { countInProgress: z.boolean(), current: GradesSchema, next: GradesSchema };
const StoredPlanSchema = z.object({ version: z.literal(PLAN_STORAGE_VERSION), datasetKey: z.string(), ...PlanFields });
// Version 1 tied the plan to the upload's savedAt; it is adopted once by the dataset it belonged to.
const LegacyPlanSchema = z.object({ version: z.literal(1), savedAt: z.string(), ...PlanFields });

/**
 * The plan belongs to one course version (`datasetKey`), so refreshing from the e-Campus keeps it and another course
 * starts empty. Storage errors read as "no plan", the same as private mode.
 */
export async function loadPlan(datasetKey: string, savedAt: string): Promise<PlanningState | null> {
  try {
    const raw = await get<unknown>(KEY, db());
    const current = StoredPlanSchema.safeParse(raw);
    if (current.success) {
      if (current.data.datasetKey !== datasetKey) return null;
      const { current: grades, next, countInProgress } = current.data;
      return { current: grades, next, countInProgress };
    }
    const legacy = LegacyPlanSchema.safeParse(raw);
    if (!legacy.success || legacy.data.savedAt !== savedAt) return null;
    const { current: grades, next, countInProgress } = legacy.data;
    const plan = { current: grades, next, countInProgress };
    await savePlan(datasetKey, plan);
    return plan;
  } catch {
    return null;
  }
}

export async function savePlan(datasetKey: string, state: PlanningState): Promise<void> {
  if (!isPersistent()) return;
  try {
    await set(KEY, { version: PLAN_STORAGE_VERSION, datasetKey, ...state }, db());
  } catch {
    // Storage unavailable: the plan still works for this session.
  }
}

export async function clearPlan(): Promise<void> {
  try {
    await del(KEY, db());
  } catch {
    // Nothing to clear.
  }
}
