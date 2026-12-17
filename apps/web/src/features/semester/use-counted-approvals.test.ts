import { sampleCurriculum, sampleTranscript } from '@easy-grades/core/fixtures';
import type { Semester, SemesterCourse } from '@easy-grades/core';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { setPersistence, type DatasetData } from '@/lib/storage';
import { clearSemesterStorage, loadCounted, saveCounted } from './semester-storage';
import { useCountedApprovals } from './use-counted-approvals';

const settled: SemesterCourse = {
  code: 'ICC330',
  name: 'FUNDAMENTOS DE CIBERSEGURANÇA E DESENVOLVIMENTO SEGURO',
  classGroup: 'T01',
  evaluations: [
    { index: 1, weight: 1, grade: 9.5 },
    { index: 2, weight: 1, grade: 9.1 },
  ],
  mee: 9.3,
  pf: null,
  mf: null,
  absences: 4,
  status: null,
  posted: false,
};
const semester = (course: SemesterCourse): Semester => ({ year: 2026, period: '2', courseCode: sampleTranscript.courseCode, courses: [course] });
const data = (course: SemesterCourse): DatasetData => ({ curriculum: sampleCurriculum, transcript: sampleTranscript, semester: semester(course) });

beforeEach(async () => {
  setPersistence(true);
  await clearSemesterStorage();
});

describe('useCountedApprovals', () => {
  it('counts a marked course in the transcript every screen reads', async () => {
    const { result } = renderHook(() => useCountedApprovals(data(settled)));
    act(() => result.current.setCounted('ICC330', true));
    await waitFor(() => expect(result.current.applied).toEqual(new Set(['ICC330'])));
    expect(result.current.data.transcript.entries.find((e) => e.code === 'ICC330')).toMatchObject({ status: 'aprovado', grade: 9.3 });
    expect(await loadCounted('2026/2')).toEqual(['ICC330']);
  });

  it('drops the mark once the e-Campus posts the course', async () => {
    await saveCounted('2026/2', ['ICC330']);
    const { result } = renderHook(() => useCountedApprovals(data({ ...settled, posted: true })));
    await waitFor(async () => expect(await loadCounted('2026/2')).toEqual([]));
    expect(result.current.applied.size).toBe(0);
  });
});
