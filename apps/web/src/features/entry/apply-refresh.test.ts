import { sampleCurriculum, sampleTranscript } from '@easy-grades/core/fixtures';
import type { Semester, SyncResult } from '@easy-grades/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearSemesterStorage, loadTermPlanned, loadUnseen, savePlanned } from '@/features/semester/semester-storage';
import { clearDataset, loadDataset, setPersistence, type Dataset } from '@/lib/storage';
import { applyRefresh } from './apply-refresh';

const savedAt = new Date(2025, 11, 14, 9, 10).toISOString();
const semester = (grades: (number | null)[]): Semester => ({
  year: 2026,
  period: '2',
  courseCode: sampleTranscript.courseCode,
  courses: [
    {
      code: 'ICC312',
      name: 'Sistemas Distribuídos',
      classGroup: 'T01',
      evaluations: grades.map((grade, index) => ({ index: index + 1, weight: 1, grade })),
      mee: null,
      pf: null,
      mf: null,
      absences: 4,
      status: null,
      posted: false,
    },
  ],
});
const before: Dataset = {
  data: { curriculum: sampleCurriculum, transcript: sampleTranscript, semester: semester([7, null]) },
  savedAt,
  revealed: true,
  source: 'ecampus',
  profileCourse: 'IE17',
};
const result = (next: Semester | null): SyncResult => ({ curriculum: sampleCurriculum, transcript: sampleTranscript, semester: next });

beforeEach(async () => {
  setPersistence(true);
  await Promise.all([clearDataset(), clearSemesterStorage()]);
});

describe('applyRefresh', () => {
  it('saves the new data, marks the changed courses and says nothing changed when nothing did', async () => {
    const quiet = await applyRefresh(before, { result: result(semester([7, null])), profileCourse: 'IE17' });
    expect(quiet?.notices).toEqual(['Tudo em dia desde 14/12.']);
    expect(await loadUnseen()).toEqual([]);

    const news = await applyRefresh(before, { result: result(semester([7, 9])), profileCourse: 'IE17' });
    expect(news?.lastSync).toEqual({ since: savedAt, changes: [expect.objectContaining({ kind: 'grade', label: 'P2', to: 9 })] });
    expect(news?.notices).toEqual([]);
    expect(await loadUnseen()).toEqual(['ICC312']);
    expect((await loadDataset())?.data.semester).toEqual(semester([7, 9]));
  });

  it('retires the planned evaluations of a course the e-Campus added one to', async () => {
    await savePlanned('2026/2', before.data.semester!.courses[0]!, [{ weight: 1 }]);
    const applied = await applyRefresh(before, { result: result(semester([7, null, null])), profileCourse: 'IE17' });
    expect(applied?.notices).toContain('O e-Campus cadastrou novas avaliações em Sistemas Distribuídos; suas previsões foram removidas.');
    expect(await loadTermPlanned('2026/2')).toEqual({});
  });

  it('keeps the saved term when the grades page could not be read', async () => {
    const applied = await applyRefresh(before, {
      result: { ...result(null), semesterError: 'ECAMPUS_CHANGED' },
      profileCourse: 'IE17',
    });
    expect(applied?.dataset.data.semester).toEqual(before.data.semester);
    expect(applied?.notices).toEqual(['Não deu para ler as notas e faltas agora. As de 14/12 continuam aqui.']);
  });

  it('gives up without a matrix for the new transcript', async () => {
    const other = { ...sampleTranscript, curriculumVersion: '1999/1' };
    expect(await applyRefresh(before, { result: { ...result(null), curriculum: null, transcript: other }, profileCourse: 'IE17' })).toBeNull();
  });
});
