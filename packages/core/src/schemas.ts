import { z } from 'zod';

export const CATEGORIES = ['obrigatoria', 'optativa', 'eletiva', 'extensao', 'outros', 'externa'] as const;
export const CategorySchema = z.enum(CATEGORIES);
export type Category = z.infer<typeof CategorySchema>;

export const STATUSES = [
  'aprovado', 'disp_nota', 'equivalencia', 'transf_real', 'disp_calend', 'disp',
  'matriculado', 'reprovado_nota', 'reprovado_freq', 'trancado', 'desconhecido',
] as const;
export const StatusSchema = z.enum(STATUSES);
export type Status = z.infer<typeof StatusSchema>;

export const CodeSchema = z.string().regex(/^[A-Z]{2,7}\d{2,3}$/);
/** The code of a degree programme (IE17), as opposed to a course code (ICC312). */
export const ProgramCodeSchema = z.string().regex(/^[A-Z0-9]{2,8}$/);
const TermSchema = z.string().regex(/^\d{4}\.[12]$/);
export const NameSchema = z.string().min(1).max(200);
const Int = z.number().int().min(0);

export const CurriculumCourseSchema = z.object({
  code: CodeSchema,
  name: NameSchema,
  category: CategorySchema,
  idealPeriod: z.number().int().min(1).max(20).nullable(),
  credits: Int,
  hours: z.object({ theory: Int, practice: Int, extension: Int, total: Int }),
  prerequisites: z.array(z.array(CodeSchema).min(1)),
});
export type CurriculumCourse = z.infer<typeof CurriculumCourseSchema>;

const RequirementSchema = z.object({ hours: Int, credits: Int });
export const REQUIREMENT_KEYS = ['obrigatoria', 'optativa', 'eletiva', 'aacc', 'extensao'] as const;

/**
 * Curriculum version as printed by e-Campus. Current courses use `2025/2`, but older ones carry `1978/S`, a bare
 * year (`1981`), a dash (`2026-1`) or a two digit year (`78/EOB`).
 */
export const CURRICULUM_VERSION_RE = /^\d{2,4}(?:[/.-][A-Za-z0-9]+)?$/;
export type RequirementKey = (typeof REQUIREMENT_KEYS)[number];

export const CurriculumSchema = z.object({
  courseCode: ProgramCodeSchema,
  courseName: z.string().max(200),
  version: z.string().regex(CURRICULUM_VERSION_RE),
  courses: z.array(CurriculumCourseSchema),
  requirements: z.object({
    totalHours: Int,
    totalCredits: Int,
    byCategory: z.object({
      obrigatoria: RequirementSchema,
      optativa: RequirementSchema,
      eletiva: RequirementSchema,
      aacc: RequirementSchema,
      extensao: RequirementSchema,
    }),
    minPeriods: Int,
    maxPeriods: Int,
    minCreditsPerPeriod: Int,
    maxCreditsPerPeriod: Int.nullable(),
  }),
});
export type Curriculum = z.infer<typeof CurriculumSchema>;

export const TranscriptEntrySchema = z.object({
  code: CodeSchema,
  name: NameSchema,
  category: CategorySchema,
  term: TermSchema,
  credits: Int.nullable(),
  hours: Int.nullable(),
  grade: z.number().min(0).max(10).nullable(),
  status: StatusSchema,
  rawStatus: z.string().max(40),
});
export type TranscriptEntry = z.infer<typeof TranscriptEntrySchema>;

export const PendingCourseSchema = z.object({
  code: CodeSchema,
  name: NameSchema,
  idealPeriod: z.number().int().min(1).max(20).nullable(),
});
export type PendingCourse = z.infer<typeof PendingCourseSchema>;

const MeasureSchema = z.object({ required: Int, done: Int, percent: z.number().min(0).max(100) });
export const OfficialComponentSchema = z.object({ hours: MeasureSchema, credits: MeasureSchema });
export type OfficialComponent = z.infer<typeof OfficialComponentSchema>;
export const OFFICIAL_COMPONENT_KEYS = ['obrigatoria', 'optativa', 'eletiva', 'aacc', 'extensao', 'total'] as const;
export type OfficialComponentKey = (typeof OFFICIAL_COMPONENT_KEYS)[number];

export const OfficialComponentsSchema = z.object({
  obrigatoria: OfficialComponentSchema.nullable(),
  optativa: OfficialComponentSchema.nullable(),
  eletiva: OfficialComponentSchema.nullable(),
  aacc: OfficialComponentSchema.nullable(),
  extensao: OfficialComponentSchema.nullable(),
  total: OfficialComponentSchema.nullable(),
});
export type OfficialComponents = z.infer<typeof OfficialComponentsSchema>;

export const EnadeRecordSchema = z.object({
  kind: z.enum(['ingressante', 'concluinte']),
  year: z.number().int().min(1990).max(2100).nullable(),
  status: z.string().min(1).max(120),
});
export type EnadeRecord = z.infer<typeof EnadeRecordSchema>;

export const TranscriptSchema = z.object({
  courseCode: ProgramCodeSchema,
  curriculumVersion: z.string().regex(CURRICULUM_VERSION_RE),
  admissionTerm: TermSchema.nullable(),
  officialCr: z.number().min(0).max(10).nullable(),
  officialProgressPercent: z.number().min(0).max(100).nullable(),
  aaccDoneHours: Int.nullable(),
  extensaoDoneHours: Int.nullable(),
  // Optional for data saved before these existed: missing values default to "not in the transcript".
  officialComponents: OfficialComponentsSchema.nullable().default(null),
  enade: z.array(EnadeRecordSchema).default([]),
  entries: z.array(TranscriptEntrySchema),
  pending: z.array(PendingCourseSchema),
});
export type Transcript = z.infer<typeof TranscriptSchema>;

export const ParseResponseSchema = z.object({ curriculum: CurriculumSchema, transcript: TranscriptSchema });
export type ParseResponse = z.infer<typeof ParseResponseSchema>;

export function isPaired(curriculum: Curriculum, transcript: Transcript): boolean {
  return curriculum.courseCode === transcript.courseCode && curriculum.version === transcript.curriculumVersion;
}
