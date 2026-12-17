import type { PlannedEvaluation, Semester, SemesterCourse } from '@easy-grades/core';
import { del, get, set } from 'idb-keyval';
import { z } from 'zod';
import { db, isPersistent } from '@/lib/storage';

const PLANNED_KEY = 'semester-planned';
const UNSEEN_KEY = 'semester-unseen';

const PlannedSchema = z.record(
  z.string().max(40),
  z.object({
    /** How many evaluations the e-Campus listed when the student planned; a higher count retires the plan. */
    registered: z.number().int().min(0).max(10),
    items: z.array(z.object({ weight: z.number().positive().max(100) })).max(10),
  }),
);
type Planned = z.infer<typeof PlannedSchema>;
const UnseenSchema = z.array(z.string().max(12)).max(30);

export const termKey = (semester: Pick<Semester, 'year' | 'period'>): string => `${semester.year}/${semester.period}`;
const plannedKey = (term: string, courseCode: string): string => `${term}|${courseCode}`;

async function read<T>(key: string, schema: z.ZodType<T>, fallback: T): Promise<T> {
  try {
    const parsed = schema.safeParse(await get<unknown>(key, db()));
    return parsed.success ? parsed.data : fallback;
  } catch {
    return fallback;
  }
}

async function write(key: string, value: unknown): Promise<void> {
  if (!isPersistent()) return;
  try {
    await set(key, value, db());
  } catch {
    // Storage unavailable: the value lasts for this session only.
  }
}

export async function loadPlanned(term: string, courseCode: string): Promise<PlannedEvaluation[]> {
  const planned = await read<Planned>(PLANNED_KEY, PlannedSchema, {});
  return planned[plannedKey(term, courseCode)]?.items ?? [];
}

export async function loadTermPlanned(term: string): Promise<Record<string, PlannedEvaluation[]>> {
  const planned = await read<Planned>(PLANNED_KEY, PlannedSchema, {});
  const prefix = `${term}|`;
  return Object.fromEntries(
    Object.entries(planned)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, entry]) => [key.slice(prefix.length), entry.items]),
  );
}

export async function savePlanned(
  term: string,
  course: Pick<SemesterCourse, 'code' | 'evaluations'>,
  items: PlannedEvaluation[],
): Promise<void> {
  const planned = await read<Planned>(PLANNED_KEY, PlannedSchema, {});
  const key = plannedKey(term, course.code);
  if (items.length === 0) delete planned[key];
  else planned[key] = { registered: course.evaluations.length, items };
  await write(PLANNED_KEY, planned);
}

/** Retires the plans of courses where the e-Campus registered a new evaluation; returns their codes. */
export async function reconcilePlanned(semester: Semester): Promise<string[]> {
  const planned = await read<Planned>(PLANNED_KEY, PlannedSchema, {});
  const term = termKey(semester);
  const retired = semester.courses
    .filter((course) => {
      const entry = planned[plannedKey(term, course.code)];
      return entry !== undefined && course.evaluations.length > entry.registered;
    })
    .map((course) => course.code);
  if (retired.length === 0) return [];
  for (const code of retired) delete planned[plannedKey(term, code)];
  await write(PLANNED_KEY, planned);
  return retired;
}

export const loadUnseen = (): Promise<string[]> => read(UNSEEN_KEY, UnseenSchema, []);
export const saveUnseen = (codes: string[]): Promise<void> => write(UNSEEN_KEY, codes);

export async function clearUnseen(): Promise<void> {
  try {
    await del(UNSEEN_KEY, db());
  } catch {
    // Nothing to clear.
  }
}

export async function clearSemesterStorage(): Promise<void> {
  try {
    await Promise.all([del(PLANNED_KEY, db()), del(UNSEEN_KEY, db())]);
  } catch {
    // Nothing to clear.
  }
}
