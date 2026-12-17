import type { PlannedEvaluation, Semester, SemesterCourse } from '@easy-grades/core';
import { z } from 'zod';
import { kvDel, kvGet, kvSet } from '@/lib/storage';

const PLANNED_KEY = 'semester-planned';
const UNSEEN_KEY = 'semester-unseen';
const COUNTED_KEY = 'semester-counted';

const PlannedSchema = z.record(
  z.string().max(40),
  z.object({
    /** How many evaluations the e-Campus listed when the student planned; a higher count retires the plan. */
    registered: z.number().int().min(0).max(10),
    items: z.array(z.object({ weight: z.number().positive().max(100) })).max(10),
  }),
);
type Planned = z.infer<typeof PlannedSchema>;
const MAX_UNSEEN = 30;
const UnseenSchema = z.array(z.string().max(12)).max(MAX_UNSEEN);

export const termKey = (semester: Pick<Semester, 'year' | 'period'>): string => `${semester.year}/${semester.period}`;
const plannedKey = (term: string, courseCode: string): string => `${term}|${courseCode}`;

async function read<T>(key: string, schema: z.ZodType<T>, fallback: T): Promise<T> {
  try {
    const parsed = schema.safeParse(await kvGet<unknown>(key));
    return parsed.success ? parsed.data : fallback;
  } catch {
    return fallback;
  }
}

async function write(key: string, value: unknown): Promise<void> {
  try {
    await kvSet(key, value);
  } catch {
    // Storage unavailable: the value lasts for this session only.
  }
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

export async function reconcilePlanned(semester: Semester): Promise<string[]> {
  const planned = await read<Planned>(PLANNED_KEY, PlannedSchema, {});
  const term = termKey(semester);
  const retired = semester.courses
    .filter((course) => {
      const entry = planned[plannedKey(term, course.code)];
      // A graded final ends the term, so whatever the student planned no longer applies.
      const finalGraded = course.pf !== null || course.mf !== null;
      return entry !== undefined && (course.evaluations.length > entry.registered || finalGraded);
    })
    .map((course) => course.code);
  if (retired.length === 0) return [];
  for (const code of retired) delete planned[plannedKey(term, code)];
  await write(PLANNED_KEY, planned);
  return retired;
}

export const loadUnseen = (): Promise<string[]> => read(UNSEEN_KEY, UnseenSchema, []);
export const saveUnseen = (codes: string[]): Promise<void> => write(UNSEEN_KEY, codes);

export async function markUnseen(codes: readonly string[]): Promise<void> {
  if (codes.length === 0) return;
  const unseen = new Set([...(await loadUnseen()), ...codes]);
  await saveUnseen([...unseen].slice(0, MAX_UNSEEN));
}

// Only the codes are kept: the grade is worked out again from the latest sync every time it is used.
const CountedSchema = z.record(z.string().max(20), z.array(z.string().max(12)).max(15));

export async function loadCounted(term: string): Promise<string[]> {
  const counted = await read<Record<string, string[]>>(COUNTED_KEY, CountedSchema, {});
  return counted[term] ?? [];
}

export async function saveCounted(term: string, codes: readonly string[]): Promise<void> {
  // Only the current term matters; an older one is dropped when the next is saved.
  await write(COUNTED_KEY, codes.length === 0 ? {} : { [term]: [...codes] });
}

export async function clearUnseen(): Promise<void> {
  try {
    await kvDel(UNSEEN_KEY);
  } catch {
    // Nothing to clear.
  }
}

export async function clearSemesterStorage(): Promise<void> {
  try {
    await Promise.all([kvDel(PLANNED_KEY), kvDel(UNSEEN_KEY), kvDel(COUNTED_KEY)]);
  } catch {
    // Nothing to clear.
  }
}
