import { z } from 'zod';
import { NameSchema, ProgramCodeSchema } from './schemas';

export const ERROR_CODES = [
  'INVALID_UPLOAD', 'MISSING_FILE', 'INVALID_PDF', 'TOO_LARGE', 'TOO_MANY_PAGES', 'NOT_CURRICULUM',
  'NOT_TRANSCRIPT', 'CURRICULUM_MISMATCH', 'PARSE_TIMEOUT', 'RATE_LIMITED', 'NOT_FOUND', 'INTERNAL',
  'ECAMPUS_AUTH', 'ECAMPUS_LOCK_GUARD', 'ECAMPUS_UNAVAILABLE', 'ECAMPUS_CHANGED', 'PROFILE_CHOICE',
  'CURRICULUM_NOT_FOUND', 'INVALID_CPF',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  INVALID_UPLOAD: 'Envio inválido. Selecione os dois PDFs e tente de novo.',
  MISSING_FILE: 'Falta um dos arquivos. Envie o currículo e o histórico.',
  INVALID_PDF: 'Um dos arquivos não é um PDF válido.',
  TOO_LARGE: 'Arquivo grande demais. O limite é 5 MB por PDF.',
  TOO_MANY_PAGES: 'Esse PDF tem páginas demais para ser um currículo ou histórico do e-Campus.',
  NOT_CURRICULUM: 'O arquivo do currículo não parece ser um "Currículo de Curso" do e-Campus.',
  NOT_TRANSCRIPT: 'O arquivo do histórico não parece ser um "Histórico Escolar Analítico" do e-Campus.',
  CURRICULUM_MISMATCH:
    'O histórico e o currículo são de cursos ou versões diferentes. Baixe o currículo da versão indicada no seu histórico.',
  PARSE_TIMEOUT: 'A leitura do PDF demorou demais. Confira se enviou o arquivo certo.',
  RATE_LIMITED: 'Muitas tentativas em pouco tempo. Aguarde um minuto e tente de novo.',
  NOT_FOUND: 'Endereço não encontrado.',
  INTERNAL: 'Não foi possível ler os arquivos agora. Tente de novo em instantes.',
  ECAMPUS_AUTH: 'CPF ou senha incorretos.',
  ECAMPUS_LOCK_GUARD:
    'Muitas tentativas com este CPF. Aguarde 15 minutos: o e-Campus bloqueia a conta depois de 5 erros.',
  ECAMPUS_UNAVAILABLE: 'O e-Campus não respondeu. Tente de novo mais tarde.',
  ECAMPUS_CHANGED: 'O e-Campus mudou a página de notas e ainda não conseguimos lê-la.',
  PROFILE_CHOICE: 'Seu CPF tem mais de um curso ativo. Escolha qual acompanhar.',
  CURRICULUM_NOT_FOUND:
    'A matriz do seu curso não está publicada no e-Campus. Escolha o curso manualmente.',
  INVALID_CPF: 'CPF inválido.',
};

// The e-Campus profile list reads "Aluno - <matrícula>"; a long digit run here means the registration leaked in.
const ProfileCourseNameSchema = NameSchema.regex(/^(?!.*\d{5})/);

export const ProfileOptionSchema = z.object({
  courseCode: ProgramCodeSchema,
  courseName: ProfileCourseNameSchema,
});
export type ProfileOption = z.infer<typeof ProfileOptionSchema>;

export const ErrorResponseSchema = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    message: z.string(),
    options: z.array(ProfileOptionSchema).max(10).optional(),
  }),
});
