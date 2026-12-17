import { describe, expect, it } from 'vitest';
import { sampleCurriculum, sampleTranscript } from './__fixtures__/sample';
import { earlyApproval, withEarlyApprovals } from './approval';
import { computeProgress } from './progress';
import type { Evaluation, Semester, SemesterCourse } from './semester-schemas';

const graded = (index: number, weight: number, grade: number | null): Evaluation => ({ index, weight, grade });

function course(code: string, overrides: Partial<SemesterCourse> = {}): SemesterCourse {
  return { code, name: code, classGroup: 'T01', evaluations: [], mee: null, pf: null, mf: null, absences: 4, status: null, posted: false, ...overrides };
}

const direct = course('ICC330', { evaluations: [graded(1, 1, 9.5), graded(2, 1, 9.1)], mee: 9.3 });
const finalPassed = course('ICC412', { evaluations: [graded(1, 3, 6.5), graded(2, 3, 6), graded(3, 4, 9.78)], mee: 7.66, pf: 5, mf: 6.77 });
const semester: Semester = { year: 2026, period: '2', courseCode: sampleTranscript.courseCode, courses: [direct, finalPassed] };

describe('earlyApproval', () => {
  it('qualifies a direct pass with every grade in, and a passed final, with the grade the transcript will get', () => {
    expect(earlyApproval(direct, 60)).toEqual({ grade: 9.3 });
    expect(earlyApproval(finalPassed, 60)).toEqual({ grade: 6.77 });
  });

  it('refuses anything still open, failed, past the absence limit or already posted', () => {
    expect(earlyApproval(course('X', { evaluations: [graded(1, 1, 9), graded(2, 1, null)] }), 60)).toBeNull();
    expect(earlyApproval(course('X', { evaluations: [graded(1, 1, 4), graded(2, 1, 6)] }), 60)).toBeNull();
    expect(earlyApproval(course('X', { evaluations: [graded(1, 1, 4), graded(2, 1, 6)], pf: 2, mf: 4 }), 60)).toBeNull();
    expect(earlyApproval({ ...direct, absences: 16 }, 60)).toBeNull();
    expect(earlyApproval({ ...direct, posted: true }, 60)).toBeNull();
    expect(earlyApproval(course('X'), 60)).toBeNull();
  });
});

describe('withEarlyApprovals', () => {
  it('turns the counted enrolments into approvals, so hours and CR include them', () => {
    const counted = withEarlyApprovals(sampleTranscript, semester, sampleCurriculum, new Set(['ICC330', 'ICC412']));
    const entry = (code: string) => counted.entries.find((e) => e.code === code && e.term === '2026.2');
    expect(entry('ICC330')).toMatchObject({ status: 'aprovado', grade: 9.3 });
    expect(entry('ICC412')).toMatchObject({ status: 'aprovado', grade: 6.77 });
    expect(entry('ICC006')).toMatchObject({ status: 'matriculado', grade: null });
    expect(counted).toMatchObject({ officialCr: null, officialProgressPercent: null });
    const before = computeProgress(sampleCurriculum, sampleTranscript).doneHours;
    expect(computeProgress(sampleCurriculum, counted).doneHours).toBe(before + 120);
  });

  it('leaves the transcript alone for codes that do not qualify or are no longer enrolled', () => {
    const open = { ...semester, courses: [{ ...direct, evaluations: [graded(1, 1, 9.5), graded(2, 1, null)] }] };
    expect(withEarlyApprovals(sampleTranscript, open, sampleCurriculum, new Set(['ICC330']))).toBe(sampleTranscript);
    expect(withEarlyApprovals(sampleTranscript, semester, sampleCurriculum, new Set())).toBe(sampleTranscript);
  });
});
