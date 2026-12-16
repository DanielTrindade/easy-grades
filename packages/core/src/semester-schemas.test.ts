import { describe, expect, it } from 'vitest';
import {
  ErrorResponseSchema,
  SemesterSchema,
  SyncLineSchema,
  checkPairing,
  type Semester,
} from './index';
import { sampleCurriculum, sampleTranscript } from './__fixtures__/sample';

const semester: Semester = {
  year: 2026,
  period: '2',
  courseCode: 'IE17',
  courses: [
    {
      code: 'FAK101',
      name: 'Física I',
      classGroup: 'T01',
      evaluations: [{ index: 3, weight: 2, grade: null }],
      mee: null,
      pf: null,
      mf: null,
      absences: 4,
      status: 'RN',
      posted: false,
    },
  ],
};

const transcript = sampleTranscript;

describe('semester schemas', () => {
  it('accepts a semester with a pending evaluation', () => {
    expect(SemesterSchema.parse(semester)).toEqual(semester);
  });

  it('rejects grades above 10 and unknown periods', () => {
    const badGrade = {
      ...semester,
      courses: [
        { ...semester.courses[0], evaluations: [{ index: 3, weight: 2, grade: 10.5 }] },
      ],
    };
    expect(() => SemesterSchema.parse(badGrade)).toThrow();
    expect(() => SemesterSchema.parse({ ...semester, period: 'verao' })).toThrow();
  });

  it('strips unknown keys (PII can never pass through the schema)', () => {
    const parsed = SemesterSchema.parse({
      ...semester,
      matricula: '00000000',
      nome: 'FULANO',
      courses: [{ ...semester.courses[0], nome: 'FULANO', matricula: '00000000' }],
    });
    expect(parsed).toEqual(semester);
    expect(JSON.stringify(parsed)).not.toContain('00000000');
    expect(JSON.stringify(parsed)).not.toContain('FULANO');
  });

  it('accepts every kind of sync line', () => {
    expect(SyncLineSchema.parse({ stage: 'notas' })).toEqual({ stage: 'notas' });
    expect(
      SyncLineSchema.parse({
        result: { curriculum: sampleCurriculum, transcript, semester, semesterError: 'ECAMPUS_CHANGED' },
      }),
    ).toEqual({
      result: { curriculum: sampleCurriculum, transcript, semester, semesterError: 'ECAMPUS_CHANGED' },
    });
    expect(
      SyncLineSchema.parse({ error: { code: 'ECAMPUS_AUTH', message: 'CPF ou senha incorretos.' } }),
    ).toEqual({ error: { code: 'ECAMPUS_AUTH', message: 'CPF ou senha incorretos.' } });
  });

  it('accepts a result without curriculum and semester', () => {
    const line = {
      result: {
        curriculum: null,
        curriculumError: 'CURRICULUM_NOT_FOUND' as const,
        transcript,
        semester: null,
        semesterError: 'ECAMPUS_CHANGED' as const,
      },
    };
    expect(SyncLineSchema.parse(line)).toEqual(line);
  });

  it('rejects a sync line mixing a stage with another key', () => {
    expect(
      SyncLineSchema.safeParse({ stage: 'notas', error: { code: 'INTERNAL', message: 'x' } }).success,
    ).toBe(false);
  });

  it('accepts profile options inside an error response', () => {
    const response = {
      error: {
        code: 'PROFILE_CHOICE' as const,
        message: 'Seu CPF tem mais de um curso ativo. Escolha qual acompanhar.',
        options: [{ courseCode: 'XX01', label: 'XX01 - Curso Fictício (Integral)' }],
      },
    };
    expect(ErrorResponseSchema.parse(response)).toEqual(response);
  });

  it('rejects pairing when course or version differs', () => {
    expect(checkPairing(sampleCurriculum, sampleTranscript)).toBe(true);
    expect(checkPairing({ ...sampleCurriculum, courseCode: 'IE18' }, sampleTranscript)).toBe(false);
    expect(checkPairing(sampleCurriculum, { ...sampleTranscript, curriculumVersion: '2025/1' })).toBe(false);
  });
});
