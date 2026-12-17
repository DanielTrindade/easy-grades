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
}

let store: UseStore | undefined;
const db = (): UseStore => (store ??= createStore('easy-grades', 'kv'));

// "Não salvar neste aparelho" keeps every record in this map: nothing reaches the disk, and nothing an earlier session
// saved on this browser (maybe another student's) leaks into the session.
const memory = new Map<string, unknown>();
let persistent = true;

export function setPersistence(enabled: boolean): void {
  if (enabled !== persistent) memory.clear();
  persistent = enabled;
}

export function isPersistent(): boolean {
  return persistent;
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  return persistent ? get<T>(key, db()) : (memory.get(key) as T | undefined);
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  if (persistent) await set(key, value, db());
  else memory.set(key, value);
}

/** "Limpar dados" means this browser, so a delete reaches the disk in either mode. */
export async function kvDel(key: string): Promise<void> {
  memory.delete(key);
  await del(key, db());
}

/** Plans and reveals belong to one course version, so they survive every refresh of that version. */
export function datasetKey(data: Pick<DatasetData, 'curriculum'>): string {
  return `${data.curriculum.courseCode}:${data.curriculum.version}`;
}

export async function loadDataset(): Promise<Dataset | null> {
  try {
    const raw = await kvGet<unknown>(KEY);
    if (raw === undefined) return null;
    const current = StoredDatasetSchema.safeParse(raw);
    if (current.success) {
      const { data, savedAt, revealed, source, profileCourse } = current.data;
      return { data, savedAt, revealed, source, profileCourse };
    }
    const legacy = LegacyDatasetSchema.safeParse(raw);
    if (legacy.success) {
      return {
        data: { ...legacy.data.data, semester: null },
        savedAt: String(legacy.data.savedAt ?? ''),
        revealed: legacy.data.revealed === true,
        source: 'pdf',
        profileCourse: null,
      };
    }
    await kvDel(KEY);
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
  const dataset: Dataset = { data, savedAt: new Date().toISOString(), revealed, source, profileCourse };
  try {
    await kvSet(KEY, { version: STORAGE_VERSION, savedAt: dataset.savedAt, revealed, source, profileCourse, data });
  } catch {
    // Storage unavailable: the dashboard still works for this session.
  }
  return dataset;
}

export async function markRevealed(): Promise<void> {
  try {
    const raw = await kvGet<Record<string, unknown>>(KEY);
    if (raw) await kvSet(KEY, { ...raw, revealed: true });
  } catch {
    // Non-critical.
  }
}

export async function clearDataset(): Promise<void> {
  try {
    await kvDel(KEY);
  } catch {
    // Nothing to clear.
  }
}

export async function writeRawForTests(value: unknown): Promise<void> {
  await kvSet(KEY, value);
}
