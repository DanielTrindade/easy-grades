import { sampleCurriculum, sampleTranscript } from '@easy-grades/core/fixtures';
import { createStore, keys } from 'idb-keyval';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearDataset,
  datasetKey,
  isPersistent,
  loadDataset,
  markRevealed,
  saveDataset,
  setPersistence,
  STORAGE_VERSION,
  writeRawForTests,
  type DatasetData,
} from './storage';

const disk = createStore('easy-grades', 'kv');
const data: DatasetData = { curriculum: sampleCurriculum, transcript: sampleTranscript, semester: null };

describe('storage', () => {
  beforeEach(async () => {
    setPersistence(true);
    await clearDataset();
  });
  afterEach(() => setPersistence(true));

  it('round-trips a dataset and remembers the reveal', async () => {
    await saveDataset(data, { source: 'ecampus', profileCourse: 'IE17', previous: null });
    const loaded = await loadDataset();
    expect(loaded).toMatchObject({ data, source: 'ecampus', profileCourse: 'IE17', revealed: false });
    await markRevealed();
    expect((await loadDataset())?.revealed).toBe(true);
  });

  it('migrates a dataset saved by the PDF-only version', async () => {
    await writeRawForTests({
      version: 1,
      savedAt: '2026-12-01T10:00:00.000Z',
      revealed: true,
      data: { curriculum: sampleCurriculum, transcript: sampleTranscript },
    });
    expect(await loadDataset()).toEqual({
      data,
      savedAt: '2026-12-01T10:00:00.000Z',
      revealed: true,
      source: 'pdf',
      profileCourse: null,
    });
  });

  it('keeps the reveal across syncs of the same course and version only', async () => {
    const first = await saveDataset(data, { source: 'ecampus', profileCourse: null, previous: null });
    const revealed = { ...first, revealed: true };
    expect((await saveDataset(data, { source: 'ecampus', profileCourse: null, previous: revealed })).revealed).toBe(true);
    const otherCourse: DatasetData = { ...data, curriculum: { ...sampleCurriculum, courseCode: 'FA01' } };
    expect((await saveDataset(otherCourse, { source: 'ecampus', profileCourse: null, previous: revealed })).revealed).toBe(false);
  });

  it('identifies a dataset by course and version', () => {
    expect(datasetKey(data)).toBe(`${sampleCurriculum.courseCode}:${sampleCurriculum.version}`);
  });

  it('keeps everything in memory while persistence is off, apart from what this browser saved before', async () => {
    await saveDataset(data, { source: 'pdf', profileCourse: null, previous: null });
    setPersistence(false);
    expect(isPersistent()).toBe(false);
    expect(await loadDataset()).toBeNull();

    await saveDataset(data, { source: 'ecampus', profileCourse: 'IE17', previous: null });
    await markRevealed();
    expect(await loadDataset()).toMatchObject({ source: 'ecampus', revealed: true });
    expect(await keys(disk)).toEqual(['dataset']);

    setPersistence(true);
    expect(await loadDataset()).toMatchObject({ source: 'pdf', revealed: false });
  });

  it('[RF-3] discards corrupted data and unknown versions', async () => {
    await writeRawForTests({ version: STORAGE_VERSION, data: { curriculum: 'nope' } });
    expect(await loadDataset()).toBeNull();
    await writeRawForTests({ version: 99, data });
    expect(await loadDataset()).toBeNull();
  });

  it('returns null when nothing is stored', async () => {
    expect(await loadDataset()).toBeNull();
  });
});
