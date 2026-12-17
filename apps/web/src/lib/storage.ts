import { ParseResponseSchema, SemesterSchema } from '@easy-grades/core';
import { createStore, del, get, set, type UseStore } from 'idb-keyval';
import { z } from 'zod';

/** Bump when the stored shape changes; older records are migrated when possible and discarded otherwise. */
export const STORAGE_VERSION = 2;
const KEY = 'dataset';

const DatasetDataSchema = ParseResponseSchema.extend({ semester: SemesterSchema.nullable() });
export type DatasetData = z.infer<typeof DatasetDataSchema>;
export type DatasetSource = 'ecampus' | 'pdf';

const StoredDatasetSchema = z.object({
  version: z.literal(STORAGE_VERSION),
  savedAt: z.string(),
  revealed: z.boolean(),
  source: z.enum(['ecampus', 'pdf']),
  profileCourse: z.string().nullable(),
  data: DatasetDataSchema,
});

const LegacyDatasetSchema = z.object({
  version: z.literal(1),
  savedAt: z.unknown(),
  revealed: z.unknown(),
  data: ParseResponseSchema,
});

export interface Dataset {
  data: DatasetData;
  savedAt: string;
  /** Whether the first-visit reveal animation already played for this dataset. */
  revealed: boolean;
  source: DatasetSource;
  /** The programme chosen among several student profiles, sent again on every refresh. */
  profileCourse: string | null;
  /** "Não salvar neste aparelho": the dataset lives in memory only. */
  ephemeral: boolean;
}

let store: UseStore | undefined;
/** The IndexedDB store shared with the other per-browser records (dataset, plan, activities, term notes). */
export const db = (): UseStore => (store ??= createStore('easy-grades', 'kv'));

let persistent = true;

/** With persistence off ("Não salvar neste aparelho") every writer in the app becomes a no-op. */
export function setPersistence(enabled: boolean): void {
  persistent = enabled;
}

export function isPersistent(): boolean {
  return persistent;
}

/** Plans and reveals belong to one course version, so they survive every refresh of that version. */
export function datasetKey(data: Pick<DatasetData, 'curriculum'>): string {
  return `${data.curriculum.courseCode}:${data.curriculum.version}`;
}

export async function loadDataset(): Promise<Dataset | null> {
  try {
    const raw = await get<unknown>(KEY, db());
    if (raw === undefined) return null;
    const current = StoredDatasetSchema.safeParse(raw);
    if (current.success) {
      const { data, savedAt, revealed, source, profileCourse } = current.data;
      return { data, savedAt, revealed, source, profileCourse, ephemeral: false };
    }
    const legacy = LegacyDatasetSchema.safeParse(raw);
    if (legacy.success) {
      return {
        data: { ...legacy.data.data, semester: null },
        savedAt: String(legacy.data.savedAt ?? ''),
        revealed: legacy.data.revealed === true,
        source: 'pdf',
        profileCourse: null,
        ephemeral: false,
      };
    }
    await del(KEY, db());
    return null;
  } catch {
    // Private mode or blocked storage: behave as if nothing was saved.
    return null;
  }
}

interface SaveMeta {
  source: DatasetSource;
  profileCourse: string | null;
  previous: Dataset | null;
}

export async function saveDataset(data: DatasetData, { source, profileCourse, previous }: SaveMeta): Promise<Dataset> {
  const revealed = previous !== null && previous.revealed && datasetKey(previous.data) === datasetKey(data);
  const dataset: Dataset = { data, savedAt: new Date().toISOString(), revealed, source, profileCourse, ephemeral: !persistent };
  if (!persistent) return dataset;
  try {
    await set(KEY, { version: STORAGE_VERSION, savedAt: dataset.savedAt, revealed, source, profileCourse, data }, db());
  } catch {
    // Storage unavailable: the dashboard still works for this session.
  }
  return dataset;
}

export async function markRevealed(): Promise<void> {
  if (!persistent) return;
  try {
    const raw = await get<Record<string, unknown>>(KEY, db());
    if (raw) await set(KEY, { ...raw, revealed: true }, db());
  } catch {
    // Non-critical.
  }
}

export async function clearDataset(): Promise<void> {
  try {
    await del(KEY, db());
  } catch {
    // Nothing to clear.
  }
}

/** Test helper: write an arbitrary value under the dataset key. */
export async function writeRawForTests(value: unknown): Promise<void> {
  await set(KEY, value, db());
}
