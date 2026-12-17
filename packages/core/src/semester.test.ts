import { describe, expect, it } from 'vitest';
import type { Evaluation, SemesterCourse } from './semester-schemas';
import { sampleCurriculum } from './__fixtures__/sample';
import { attendance, ceilTenth, courseHours, projectGrade, weightedMean } from './semester';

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

const graded = (weight: number, grade: number, index = 1): Evaluation => ({ index, weight, grade });
const pending = (weight: number, index = 9): Evaluation => ({ index, weight, grade: null });

describe('attendance', () => {
  it('computes the absence limit and the classes still allowed', () => {
    expect(attendance(12, 60)).toEqual({ absences: 12, limit: 15, classesLeft: 1, tone: 'warning' });
    expect(attendance(6, 60)).toEqual({ absences: 6, limit: 15, classesLeft: 4, tone: 'ok' });
    expect(attendance(8, 90)).toEqual({ absences: 8, limit: 22, classesLeft: 7, tone: 'ok' });
    expect(attendance(16, 60)).toEqual({ absences: 16, limit: 15, classesLeft: 0, tone: 'danger' });
  });

  it('keeps absences without a known course load and invents no limit [RF-5]', () => {
    expect(attendance(4, null)).toEqual({ absences: 4, limit: null, classesLeft: null, tone: 'ok' });
  });

  it('keeps unposted absences unknown instead of reading them as zero', () => {
    expect(attendance(null, 60)).toEqual({ absences: null, limit: 15, classesLeft: null, tone: 'ok' });
  });
});

describe('courseHours', () => {
  it('finds the course load by code', () => {
    const match = sampleCurriculum.courses[0]!;
    expect(courseHours(sampleCurriculum, match.code)).toBe(match.hours.total);
    expect(courseHours(sampleCurriculum, 'FAK999')).toBeNull();
  });
});

describe('weightedMean', () => {
  it('weighs graded evaluations only', () => {
    expect(weightedMean([graded(2, 6), graded(2, 7), graded(1, 9), pending(1)])).toBe(7);
    expect(weightedMean([pending(1)])).toBeNull();
  });
});

describe('ceilTenth', () => {
  it('rounds up to the next tenth with floating point tolerance', () => {
    expect(ceilTenth(9.25)).toBe(9.3);
    expect(ceilTenth(5)).toBe(5);
    expect(ceilTenth(6.5000000001)).toBe(6.5);
    expect(ceilTenth(9.2999999999)).toBe(9.3);
  });

  it('never returns negative zero', () => {
    expect(Object.is(ceilTenth(-1e-12), 0)).toBe(true);
    expect(Object.is(ceilTenth(0), 0)).toBe(true);
  });
});

describe('projectGrade', () => {
  it('reports a final already taken from the posted PF and MF instead of the grade still needed', () => {
    const taken = course([graded(3, 6.5), graded(3, 6, 2), graded(4, 9.78, 3)], { mee: 7.66, pf: 5, mf: 6.77 });
    expect(projectGrade(taken)).toEqual({ kind: 'finalTaken', finalGrade: 5, finalMean: 6.77, passed: true });
    const noMf = course([graded(1, 4), graded(1, 6, 2)], { pf: 2 });
    expect(projectGrade(noMf)).toMatchObject({ kind: 'finalTaken', finalGrade: 2, passed: false });
    expect((projectGrade(noMf) as { finalMean: number }).finalMean).toBeCloseTo(4);
  });

  it('lets a posted final win over an empty evaluation column and over planned evaluations', () => {
    const withEmptyColumn = course([graded(1, 4), graded(1, 6, 2), pending(1, 3)], { pf: 6, mf: 5.33 });
    expect(projectGrade(withEmptyColumn)).toMatchObject({ kind: 'finalTaken', passed: true });
    expect(projectGrade(course([graded(1, 4), graded(1, 6, 2)], { pf: 6, mf: 5.33 }), [{ weight: 1 }])).toMatchObject({ kind: 'finalTaken' });
  });

  it('decides with the MEE the e-Campus publishes when it has one', () => {
    expect(projectGrade(course([graded(1, 7.99), graded(1, 8, 2)], { mee: 8, pf: 8, mf: 8 }))).toEqual({ kind: 'direct' });
    expect(projectGrade(course([graded(1, 4.9), graded(1, 5.2, 2)], { mee: 5, pf: 5 }))).toEqual({
      kind: 'finalTaken',
      finalGrade: 5,
      finalMean: 5,
      passed: true,
    });
  });

  it('keeps a direct pass when the e-Campus copies an exempt MEE into the PF', () => {
    expect(projectGrade(course([graded(1, 9), graded(1, 8.6, 2)], { mee: 8.8, pf: 8.8, mf: 8.8 }))).toEqual({ kind: 'direct' });
  });

  it('projects the grade needed in a registered pending evaluation', () => {
    expect(projectGrade(course([graded(1, 6.5), graded(1, 7, 2), pending(2)]))).toEqual({
      kind: 'pending',
      mean: 6.75,
      neededForDirect: 9.3,
      directImpossible: false,
      guaranteed: false,
    });
    expect(projectGrade(course([graded(1, 8.5), graded(1, 9, 2), pending(1)]))).toMatchObject({
      kind: 'pending',
      neededForDirect: 6.5,
    });
  });

  it('marks direct approval impossible when the pending grades would need more than ten', () => {
    expect(projectGrade(course([graded(2, 5), graded(1, 8, 2), pending(2)]))).toEqual({
      kind: 'pending',
      mean: 6,
      neededForDirect: null,
      directImpossible: true,
      guaranteed: false,
    });
  });

  it('accepts exactly ten as still possible', () => {
    expect(projectGrade(course([graded(1, 0.2), graded(3, 8.6, 2), pending(3)]))).toMatchObject({
      kind: 'pending',
      neededForDirect: 10,
      directImpossible: false,
    });
  });

  it('counts planned evaluations as pending and ignores non-positive planned weights', () => {
    const base = course([graded(1, 6.5), graded(1, 7, 2), pending(2)]);
    expect(projectGrade(base, [{ weight: 1 }])).toMatchObject({ kind: 'pending', neededForDirect: 8.9 });
    expect(projectGrade(base, [{ weight: -2 }, { weight: 0 }])).toEqual(projectGrade(base));
    expect(projectGrade(course([graded(1, 9)]), [{ weight: -1 }])).toEqual({ kind: 'direct' });
  });

  it('reports a pending course with no grade yet without a mean', () => {
    expect(projectGrade(course([pending(1), pending(2, 10)]))).toEqual({
      kind: 'pending',
      mean: null,
      neededForDirect: 8,
      directImpossible: false,
      guaranteed: false,
    });
  });

  it('marks the direct pass guaranteed from the rounded grade', () => {
    expect(projectGrade(course([graded(1, 10), graded(1, 10, 2), graded(1, 10, 3), graded(1, 10, 4), graded(1, 10, 5), pending(1)]))).toEqual({
      kind: 'pending',
      mean: 10,
      neededForDirect: 0,
      directImpossible: false,
      guaranteed: true,
    });
  });

  it('projects the final exam grade or reports it impossible', () => {
    expect(projectGrade(course([graded(2, 5), graded(1, 5, 2)]))).toEqual({ kind: 'final', needed: 5 });
    expect(projectGrade(course([graded(1, 2), graded(1, 2, 2)]))).toEqual({ kind: 'finalImpossible' });
  });

  it('accepts a final exam need of exactly ten', () => {
    expect(projectGrade(course([graded(1, 0.1), graded(1.5, 4.1, 2)]))).toEqual({ kind: 'final', needed: 10 });
  });

  it('needs zero in the final, never negative zero, when the mean is just below eight', () => {
    const result = projectGrade(course([graded(1, 7.9)]));
    expect(result.kind).toBe('final');
    expect(result.kind === 'final' && Object.is(result.needed, 0)).toBe(true);
  });

  it('passes directly at a mean of exactly eight despite floating point error', () => {
    expect(projectGrade(course([graded(1, 2.9), graded(3, 9.7, 2)]))).toEqual({ kind: 'direct' });
    expect(projectGrade(course([graded(1, 8)]))).toEqual({ kind: 'direct' });
  });

  it('handles posted and empty courses', () => {
    expect(projectGrade(course([graded(1, 8)], { posted: true }))).toEqual({ kind: 'posted' });
    expect(projectGrade(course([]))).toEqual({ kind: 'waiting' });
  });

  it('agrees with exact arithmetic on direct pass and final exam needs', () => {
    const weights = [1, 1.5, 2, 3];
    const grades = Array.from({ length: 21 }, (_, i) => i / 2);
    for (const w1 of weights) {
      for (const w2 of weights) {
        for (const g1 of grades) {
          for (const g2 of grades) {
            // Weights in halves and grades in halves make every sum an exact integer in quarters.
            const den = (w1 + w2) * 2;
            const num = w1 * 2 * g1 * 2 + w2 * 2 * g2 * 2;
            const result = projectGrade(course([graded(w1, g1), graded(w2, g2, 2)]));
            if (num >= 8 * 2 * den) {
              expect(result).toEqual({ kind: 'direct' });
              continue;
            }
            const neededQuarters = 15 * 2 * den - 2 * num;
            if (neededQuarters > 10 * 2 * den) {
              expect(result).toEqual({ kind: 'finalImpossible' });
              continue;
            }
            const tenths = Math.max(0, Math.ceil((neededQuarters * 10) / (2 * den)));
            expect(result).toEqual({ kind: 'final', needed: tenths / 10 });
          }
        }
      }
    }
  });
});
