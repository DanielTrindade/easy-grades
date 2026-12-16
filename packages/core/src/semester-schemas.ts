import { z } from 'zod';
import { ErrorResponseSchema } from './errors';
import { CurriculumSchema, TranscriptSchema, type Curriculum, type Transcript } from './schemas';

export const PERIODS = ['1', '2', 'ferias1', 'ferias2', 'especial'] as const;
export type Period = (typeof PERIODS)[number];

export const PERIOD_CODES: Record<string, Period> = {
  '201': '1',
  '202': '2',
  '203': 'ferias1',
  '204': 'ferias2',
  '401': 'especial',
};

export const Grade = z.number().min(0).max(10).nullable();

export const EvaluationSchema = z.object({
  index: z.number().int().min(1).max(10),
  weight: z.number().positive().max(100),
  grade: Grade,
});
export type Evaluation = z.infer<typeof EvaluationSchema>;

export const SemesterCourseSchema = z.object({
  code: z.string().regex(/^[A-Z0-9]{3,10}$/),
  name: z.string().min(1).max(200),
  classGroup: z.string().max(12),
  evaluations: z.array(EvaluationSchema).max(10),
  mee: Grade,
  pf: Grade,
  mf: Grade,
  absences: z.number().int().min(0).max(999).nullable(),
  status: z.string().max(4).nullable(),
  posted: z.boolean(),
});
export type SemesterCourse = z.infer<typeof SemesterCourseSchema>;

export const SemesterSchema = z.object({
  year: z.number().int().min(1960).max(2100),
  period: z.enum(PERIODS),
  courseCode: z.string().regex(/^[A-Z0-9]{2,8}$/),
  courses: z.array(SemesterCourseSchema).max(30),
});
export type Semester = z.infer<typeof SemesterSchema>;

export const SyncStageSchema = z.enum(['historico', 'notas', 'montando']);
export type SyncStage = z.infer<typeof SyncStageSchema>;

export const SyncResultSchema = z.object({
  curriculum: CurriculumSchema.nullable(),
  curriculumError: z.literal('CURRICULUM_NOT_FOUND').optional(),
  transcript: TranscriptSchema,
  semester: SemesterSchema.nullable(),
  semesterError: z.literal('ECAMPUS_CHANGED').optional(),
});
export type SyncResult = z.infer<typeof SyncResultSchema>;

const SyncErrorLineSchema = z.object({ error: ErrorResponseSchema.shape.error.strict() }).strict();

export const SyncLineSchema = z.union([
  z.object({ stage: SyncStageSchema }).strict(),
  z.object({ result: SyncResultSchema }).strict(),
  SyncErrorLineSchema,
]);

export function checkPairing(curriculum: Curriculum, transcript: Transcript): boolean {
  return curriculum.courseCode === transcript.courseCode && curriculum.version === transcript.curriculumVersion;
}
