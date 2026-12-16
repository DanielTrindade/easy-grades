import { describe, expect, it } from 'vitest';
import type { Evaluation, SemesterCourse } from './semester-schemas';
import { sampleCurriculum } from './__fixtures__/sample';
import { attendance, ceilTenth, courseHours, project, weightedMean } from './semester';

function course(evaluations: Evaluation[], overrides: Partial<SemesterCourse> = {}): SemesterCourse {
  return {
    code: 'FAK101',
    name: 'Física I',
    classGroup: 'T01',
    evaluations,
    mee: null,
    pf: null,
    mf: null,
    absences: null,
    status: null,
    posted: false,
    ...overrides,
  };
}

describe('attendance', () => {
  it('calcula o limite e as aulas restantes', () => {
    expect(attendance(12, 60)).toEqual({ absences: 12, limit: 15, classesLeft: 1, tone: 'warning' });
    expect(attendance(6, 60)).toEqual({ absences: 6, limit: 15, classesLeft: 4, tone: 'ok' });
    expect(attendance(8, 90)).toEqual({ absences: 8, limit: 22, classesLeft: 7, tone: 'ok' });
    expect(attendance(16, 60)).toEqual({ absences: 16, limit: 15, classesLeft: 0, tone: 'danger' });
  });

  it('mantém faltas sem CH conhecida sem inventar um limite [RF-5]', () => {
    expect(attendance(4, null)).toEqual({ absences: 4, limit: null, classesLeft: null, tone: 'ok' });
  });

  it('returns zero absences when no absences are known', () => {
    expect(attendance(null, 60)).toEqual({ absences: 0, limit: 15, classesLeft: 7, tone: 'ok' });
  });
});

describe('semester grade projection', () => {
  it('finds course hours by code', () => {
    const match = sampleCurriculum.courses[0]!;
    expect(courseHours(sampleCurriculum, match.code)).toBe(match.hours.total);
    expect(courseHours(sampleCurriculum, 'FAK999')).toBeNull();
  });

  it('calculates a weighted mean from graded evaluations only', () => {
    expect(
      weightedMean([
        { index: 1, weight: 2, grade: 6 },
        { index: 2, weight: 2, grade: 7 },
        { index: 3, weight: 1, grade: 9 },
        { index: 4, weight: 1, grade: null },
      ]),
    ).toBe(7);
    expect(weightedMean([{ index: 1, weight: 1, grade: null }])).toBeNull();
  });

  it('rounds required grades up to the next tenth with floating point tolerance', () => {
    expect(ceilTenth(9.25)).toBe(9.3);
    expect(ceilTenth(5)).toBe(5);
  });

  it('projects the required score for a registered pending evaluation', () => {
    expect(
      project(
        course([
          { index: 1, weight: 1, grade: 6.5 },
          { index: 2, weight: 1, grade: 7 },
          { index: 3, weight: 2, grade: null },
        ]),
      ),
    ).toEqual({ kind: 'pending', mean: 6.75, neededForDirect: 9.3, directImpossible: false, guaranteed: false });
  });

  it('marks direct approval impossible when pending scores would need to exceed ten', () => {
    expect(
      project(
        course([
          { index: 1, weight: 2, grade: 5 },
          { index: 2, weight: 1, grade: 8 },
          { index: 3, weight: 2, grade: null },
        ]),
      ),
    ).toEqual({ kind: 'pending', mean: 6, neededForDirect: null, directImpossible: true, guaranteed: false });
  });

  it('includes planned evaluations among pending weights', () => {
    const result = project(
      course([
        { index: 1, weight: 1, grade: 6.5 },
        { index: 2, weight: 1, grade: 7 },
        { index: 3, weight: 2, grade: null },
      ]),
      [{ weight: 1 }],
    );
    expect(result).toEqual({ kind: 'pending', mean: 6.75, neededForDirect: 8.9, directImpossible: false, guaranteed: false });
  });

  it('projects the final exam score or reports it impossible', () => {
    expect(
      project(
        course([
          { index: 1, weight: 2, grade: 5 },
          { index: 2, weight: 1, grade: 5 },
        ]),
      ),
    ).toEqual({ kind: 'final', needed: 5 });
    expect(
      project(
        course([
          { index: 1, weight: 1, grade: 2 },
          { index: 2, weight: 1, grade: 2 },
        ]),
      ),
    ).toEqual({ kind: 'finalImpossible' });
  });

  it('handles direct, posted, waiting, and already guaranteed outcomes', () => {
    expect(project(course([{ index: 1, weight: 1, grade: 8.5 }]))).toEqual({ kind: 'direct' });
    expect(project(course([{ index: 1, weight: 1, grade: 8 }], { posted: true }))).toEqual({ kind: 'posted' });
    expect(project(course([]))).toEqual({ kind: 'waiting' });
    expect(
      project(
        course([
          { index: 1, weight: 1, grade: 10 },
          { index: 2, weight: 1, grade: 10 },
          { index: 3, weight: 1, grade: 10 },
          { index: 4, weight: 1, grade: 10 },
          { index: 5, weight: 1, grade: 10 },
          { index: 6, weight: 1, grade: null },
        ]),
      ),
    ).toEqual({ kind: 'pending', mean: 10, neededForDirect: 0, directImpossible: false, guaranteed: true });
  });
});
