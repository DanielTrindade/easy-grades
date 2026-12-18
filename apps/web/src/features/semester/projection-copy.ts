import {
  ABSENCES_PER_CLASS,
  DIRECT_PASS_MEAN,
  FINAL_PASS_MEAN,
  attendance,
  projectGrade,
  weightedMean,
  type EarlyApproval,
  type PlannedEvaluation,
  type Projection,
  type RiskTone,
  type SemesterCourse,
} from '@easy-grades/core';
import { formatGrade } from '@/lib/format';

export type SummaryTone = RiskTone | 'pen';

export const tenth = (value: number): string => value.toFixed(1).replace('.', ',');
export const weightText = (weight: number): string => (Number.isInteger(weight) ? String(weight) : tenth(weight));
const FINAL_FORMULA = `${3 * FINAL_PASS_MEAN} − 2 × média`;

export interface AttendanceSummary {
  text: string;
  tone: RiskTone;
  /** Classes missed and classes allowed, for the dots; null without a known limit. */
  used: number | null;
  total: number | null;
  /** In absences, as the e-Campus counts them. */
  limit: number | null;
}

export function attendanceSummary(absences: number | null, hours: number | null): AttendanceSummary {
  const result = attendance(absences, hours);
  if (absences === null) return { text: 'sem faltas lançadas', tone: 'ok', used: null, total: null, limit: result.limit };
  if (result.limit === null || result.classesLeft === null) return { text: `${absences} faltas`, tone: 'ok', used: null, total: null, limit: null };
  const total = Math.floor(result.limit / ABSENCES_PER_CLASS);
  const used = Math.floor(absences / ABSENCES_PER_CLASS);
  let text: string;
  if (result.tone === 'danger') text = 'passou do limite';
  else if (result.classesLeft === 0) text = 'não pode faltar mais';
  else text = result.classesLeft === 1 ? 'resta 1 aula' : `restam ${result.classesLeft} aulas`;
  return { text, tone: result.tone, used, total, limit: result.limit };
}

export interface GradeSummary {
  mean: string | null;
  text: string;
  tone: SummaryTone;
}

export function pendingTarget(course: SemesterCourse, planned: readonly PlannedEvaluation[]): string {
  const pending = course.evaluations.filter((evaluation) => evaluation.grade === null);
  return pending.length === 1 && planned.length === 0 ? `na P${pending[0]!.index}` : 'nas que faltam';
}

/** `overLimit`: past the absence limit, the course fails on attendance whatever the grade. */
export function gradeSummary(course: SemesterCourse, planned: readonly PlannedEvaluation[] = [], overLimit = false): GradeSummary {
  const average = weightedMean(course.evaluations);
  const mean = average === null ? null : tenth(average);
  const projection = projectGrade(course, planned);
  if (overLimit && projection.kind !== 'posted') return { mean, text: 'reprova por falta', tone: 'danger' };
  switch (projection.kind) {
    case 'posted':
      return { mean, text: 'lançada no histórico', tone: 'ok' };
    case 'waiting':
      return { mean, text: 'aguardando notas', tone: 'ok' };
    case 'direct':
      return { mean, text: 'aprovado direto', tone: 'ok' };
    case 'finalImpossible':
      return { mean, text: 'não dá mais', tone: 'danger' };
    case 'finalTaken': {
      const finalMean = formatGrade(projection.finalMean);
      return projection.passed
        ? { mean: finalMean, text: 'aprovado na final', tone: 'ok' }
        : { mean: finalMean, text: 'reprovado na final', tone: 'danger' };
    }
    case 'final':
      if (projection.needed === 0) return { mean, text: 'final: passa com qualquer nota', tone: 'pen' };
      return { mean, text: `final: precisa ${tenth(projection.needed)}`, tone: projection.needed >= DIRECT_PASS_MEAN ? 'warning' : 'pen' };
    case 'pending':
      if (projection.directImpossible) return { mean, text: 'vai para a final', tone: 'pen' };
      if (projection.guaranteed) return { mean, text: 'aprovado direto garantido', tone: 'ok' };
      return {
        mean,
        text: `precisa ${tenth(projection.neededForDirect!)} ${pendingTarget(course, planned)}`,
        tone: projection.neededForDirect! >= DIRECT_PASS_MEAN ? 'warning' : 'ok',
      };
  }
}

export function projectionLines(
  course: SemesterCourse,
  planned: readonly PlannedEvaluation[],
  projection: Projection,
  overLimit: boolean,
): string[] {
  const final = `vai para a final e precisa de ${FINAL_FORMULA} nela.`;
  if (overLimit && projection.kind !== 'posted') return ['Passou do limite de faltas: reprova por falta, qualquer que seja a nota.'];
  switch (projection.kind) {
    case 'posted':
      return ['A nota já está no histórico.'];
    case 'waiting':
      return ['Ainda sem notas lançadas.'];
    case 'direct':
      return [`Passou direto, com média ${DIRECT_PASS_MEAN} ou mais.`];
    case 'final':
      if (projection.needed === 0) return ['Vai para a final e passa com qualquer nota nela.'];
      return [`Vai para a final e precisa de ${tenth(projection.needed)} nela.`];
    case 'finalImpossible':
      return ['Não dá mais para aprovar, nem com 10 na final.'];
    case 'finalTaken': {
      const exam = projection.finalGrade === null ? 'Fez a final' : `Fez a final (${tenth(projection.finalGrade)})`;
      const finalMean = formatGrade(projection.finalMean);
      return projection.passed
        ? [`${exam} e passou com média final ${finalMean}.`]
        : [`${exam} e ficou com média final ${finalMean}, abaixo de ${FINAL_PASS_MEAN}.`];
    }
    case 'pending':
      if (projection.guaranteed) return ['Passa direto mesmo sem nota nas que faltam.'];
      if (projection.directImpossible) return [`Passar direto não dá mais; ${final}`];
      return [
        `Para passar direto (média ${DIRECT_PASS_MEAN}): ${tenth(projection.neededForDirect!)} ${pendingTarget(course, planned)}.`,
        `Se a média ficar abaixo de ${DIRECT_PASS_MEAN}, ${final}`,
      ];
  }
}

export interface CourseOutlook {
  presence: AttendanceSummary;
  grade: GradeSummary;
  projection: Projection;
  overLimit: boolean;
}

export function courseOutlook(course: SemesterCourse, hours: number | null, planned: readonly PlannedEvaluation[] = []): CourseOutlook {
  const projection = projectGrade(course, planned);
  const counted = attendanceSummary(course.absences, hours);
  const overLimit = counted.tone === 'danger';
  // With the final graded the term is over, so the classes left are no longer a warning.
  const presence: AttendanceSummary = projection.kind === 'finalTaken' && counted.tone === 'warning' ? { ...counted, tone: 'ok' } : counted;
  return { presence, grade: gradeSummary(course, planned, overLimit), projection, overLimit };
}

export const COUNTING_ROW = 'contando nas estatísticas';

export interface CountingCopy {
  text: string;
  action: string;
  next: boolean;
  tone: 'ok' | 'muted';
}

export function countingCopy(approval: EarlyApproval | null, counted: boolean, applied: boolean): CountingCopy | null {
  if (applied && approval) {
    const grade = formatGrade(approval.grade);
    return { text: `Contando como aprovada, com ${grade}, nas horas, no progresso e no CR, até o e-Campus efetivar.`, action: 'Não contar mais', next: false, tone: 'ok' };
  }
  if (counted) {
    return { text: 'Marcada para contar, mas não está contando agora: algo mudou nas notas, nas faltas ou no histórico.', action: 'Remover a marcação', next: false, tone: 'muted' };
  }
  if (approval) {
    const grade = formatGrade(approval.grade);
    return { text: `As notas já garantem a aprovação, com ${grade}. O e-Campus ainda não efetivou.`, action: 'Contar como aprovada', next: true, tone: 'ok' };
  }
  return null;
}

// "Encaminhada": no danger and no final ahead. Posted courses are done, so they are left out.
export function semesterSummary(courses: readonly SemesterCourse[], hoursOf: (code: string) => number | null): string | null {
  const open = courses.filter((course) => !course.posted);
  if (open.length === 0) return null;
  let onTrack = 0;
  let final = 0;
  let risk = 0;
  let waiting = 0;
  for (const course of open) {
    const { grade, projection } = courseOutlook(course, hoursOf(course.code));
    if (grade.tone === 'danger') risk += 1;
    else if (projection.kind === 'waiting') waiting += 1;
    else if (projection.kind === 'final' || (projection.kind === 'pending' && projection.directImpossible)) final += 1;
    else onTrack += 1;
  }
  const parts = [`${onTrack} de ${open.length} encaminhadas`];
  if (final > 0) parts.push(`${final} na final`);
  if (risk > 0) parts.push(`${risk} em risco`);
  if (waiting > 0) parts.push(`${waiting} sem notas`);
  return `Semestre: ${parts.join(', ')}`;
}

export const listNames = (names: readonly string[]): string =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;

export function countedNoteText(names: readonly string[]): string {
  const one = names.length === 1;
  return `${listNames(names)} ${one ? 'já entra como aprovada' : 'já entram como aprovadas'} nas horas, no progresso e no CR, até o e-Campus efetivar. Enquanto isso, o CR e o percentual são os calculados pelo app.`;
}

const RANK: Record<SummaryTone, number> = { danger: 2, warning: 1, pen: 0, ok: 0 };
export const riskRank = (tone: SummaryTone): number => RANK[tone];
