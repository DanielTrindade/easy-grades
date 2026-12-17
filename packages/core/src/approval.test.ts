import { describe, expect, it } from 'vitest';
import { sampleCurriculum, sampleTranscript } from './__fixtures__/sample';
import { applyEarlyApprovals, earlyApproval } from './approval';
import { paceInsights } from './insights';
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
    expect(earlyApproval(course('X', { evaluations: [graded(1, 1, 9), graded(2, 2, 8.5)] }), 60)).toEqual({ grade: 8.67 });
  });

  it('refuses anything still open, failed, past or without a known absence limit, or already posted', () => {
    expect(earlyApproval(course('X', { evaluations: [graded(1, 1, 9), graded(2, 1, null)] }), 60)).toBeNull();
    expect(earlyApproval(course('X', { evaluations: [graded(1, 1, 4), graded(2, 1, 6)] }), 60)).toBeNull();
    expect(earlyApproval(course('X', { evaluations: [graded(1, 1, 4), graded(2, 1, 6)], pf: 2, mf: 4 }), 60)).toBeNull();
    expect(earlyApproval({ ...direct, absences: 16 }, 60)).toBeNull();
    expect(earlyApproval({ ...direct, absences: null }, 60)).toBeNull();
    expect(earlyApproval(direct, null)).toBeNull();
    expect(earlyApproval({ ...direct, posted: true }, 60)).toBeNull();
    expect(earlyApproval(course('X'), 60)).toBeNull();
  });
});

describe('applyEarlyApprovals', () => {
  it('turns the counted enrolments of the term into approvals, so hours and CR include them', () => {
    const { transcript, applied } = applyEarlyApprovals(sampleTranscript, semester, sampleCurriculum, new Set(['ICC330', 'ICC412']));
    const entry = (code: string) => transcript.entries.find((e) => e.code === code && e.term === '2026.2');
    expect(entry('ICC330')).toMatchObject({ status: 'aprovado', grade: 9.3 });
    expect(entry('ICC412')).toMatchObject({ status: 'aprovado', grade: 6.77 });
    expect(entry('ICC006')).toMatchObject({ status: 'matriculado', grade: null });
    expect(applied).toEqual(new Set(['ICC330', 'ICC412']));
    expect(transcript).toMatchObject({ officialCr: null, officialProgressPercent: null });
    expect(computeProgress(sampleCurriculum, transcript).doneHours).toBe(computeProgress(sampleCurriculum, sampleTranscript).doneHours + 120);
  });

  it('changes nothing for codes that do not qualify, another term, or another programme', () => {
    const open = { ...semester, courses: [{ ...direct, evaluations: [graded(1, 1, 9.5), graded(2, 1, null)] }] };
    const none = (s: Semester, codes: string[]) => applyEarlyApprovals(sampleTranscript, s, sampleCurriculum, new Set(codes));
    expect(none(open, ['ICC330'])).toEqual({ transcript: sampleTranscript, applied: new Set() });
    expect(none(semester, [])).toEqual({ transcript: sampleTranscript, applied: new Set() });
    expect(none({ ...semester, year: 2027, period: '1' }, ['ICC330'])).toEqual({ transcript: sampleTranscript, applied: new Set() });
    expect(none({ ...semester, courseCode: 'FA01' }, ['ICC330'])).toEqual({ transcript: sampleTranscript, applied: new Set() });
  });

  it('keeps the pace on the terms already closed', () => {
    const { transcript } = applyEarlyApprovals(sampleTranscript, semester, sampleCurriculum, new Set(['ICC330', 'ICC412']));
    expect(paceInsights(sampleCurriculum, transcript).avgHoursPerTerm).toBe(paceInsights(sampleCurriculum, sampleTranscript).avgHoursPerTerm);
  });
});
