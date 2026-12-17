import { z } from 'zod';
import { ErrorResponseSchema } from './errors';
import { CodeSchema, CurriculumSchema, NameSchema, ProgramCodeSchema, TranscriptSchema } from './schemas';

export const PERIODS = ['1', '2', 'ferias1', 'ferias2', 'especial'] as const;
export type Period = (typeof PERIODS)[number];

export const PERIOD_CODES: Record<string, Period> = {
  '201': '1',
  '202': '2',
  '203': 'ferias1',
  '204': 'ferias2',
  '401': 'especial',
};

const NullableGradeSchema = z.number().min(0).max(10).nullable();

export const EvaluationSchema = z.object({
  index: z.number().int().min(1).max(10),
  weight: z.number().positive().max(100),
  grade: NullableGradeSchema,
});
export type Evaluation = z.infer<typeof EvaluationSchema>;

export const SemesterCourseSchema = z.object({
  code: CodeSchema,
  name: NameSchema,
  classGroup: z.string().max(12),
  evaluations: z.array(EvaluationSchema).max(10),
  mee: NullableGradeSchema,
  pf: NullableGradeSchema,
  mf: NullableGradeSchema,
  absences: z.number().int().min(0).max(999).nullable(),
  status: z.string().max(4).nullable(),
  posted: z.boolean(),
});
export type SemesterCourse = z.infer<typeof SemesterCourseSchema>;

export const SemesterSchema = z.object({
  year: z.number().int().min(1960).max(2100),
  period: z.enum(PERIODS),
  courseCode: ProgramCodeSchema,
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
