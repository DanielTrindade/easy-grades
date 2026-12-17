import type { Curriculum, Status, Transcript } from './schemas';
import type { Semester, SemesterCourse } from './semester-schemas';
import { DIRECT_PASS_MEAN, FINAL_PASS_MEAN, attendance, courseHours, projectGrade, type Projection, type RiskTone } from './semester';
import { STATUS_LABELS } from './status';

interface ChangeSubject {
  courseCode: string;
  courseName: string;
}

export type Change = ChangeSubject &
  (
    | { kind: 'grade'; label: string; from: number | null; to: number }
    | { kind: 'evaluationAdded'; label: string; weight: number }
    | { kind: 'absences'; from: number | null; to: number }
    | { kind: 'final'; to: number }
    | { kind: 'posted' }
    | { kind: 'transcript'; status: Status }
  );

export interface SyncSnapshot {
  semester: Semester | null;
  transcript: Transcript;
}

const evaluationLabel = (index: number): string => `P${index}`;

function isExemptCopy(course: SemesterCourse): boolean {
  // An exempt student (MEE ≥ 8) gets the exercise mean copied into PF; that PF is not an exam taken.
  return course.mee !== null && course.mee >= DIRECT_PASS_MEAN && course.pf === course.mee;
}

function courseChanges(prev: SemesterCourse, next: SemesterCourse): Change[] {
  const subject = { courseCode: next.code, courseName: next.name };
  const changes: Change[] = [];
  const before = new Map(prev.evaluations.map((evaluation) => [evaluation.index, evaluation]));

  for (const evaluation of next.evaluations) {
    const old = before.get(evaluation.index);
    const label = evaluationLabel(evaluation.index);
    if (evaluation.grade !== null && evaluation.grade !== old?.grade) {
      changes.push({ ...subject, kind: 'grade', label, from: old?.grade ?? null, to: evaluation.grade });
    } else if (!old && evaluation.grade === null) {
      changes.push({ ...subject, kind: 'evaluationAdded', label, weight: evaluation.weight });
    }
  }
  const firstZero = prev.absences === null && next.absences === 0;
  if (next.absences !== null && next.absences !== prev.absences && !firstZero) {
    changes.push({ ...subject, kind: 'absences', from: prev.absences, to: next.absences });
  }
  if (next.pf !== null && next.pf !== prev.pf && !isExemptCopy(next)) {
    changes.push({ ...subject, kind: 'final', to: next.pf });
  }
  if (next.posted && !prev.posted) changes.push({ ...subject, kind: 'posted' });
  return changes;
}

const blank = (course: SemesterCourse): SemesterCourse => ({ ...course, evaluations: [], absences: null, pf: null, posted: false });

function semesterChanges(prev: Semester | null, next: Semester | null): Change[] {
  if (!prev || !next || prev.year !== next.year || prev.period !== next.period) return [];
  const before = new Map(prev.courses.map((course) => [course.code, course]));
  return next.courses.flatMap((course) => courseChanges(before.get(course.code) ?? blank(course), course));
}

function transcriptChanges(prev: Transcript, next: Transcript): Change[] {
  const key = (entry: { code: string; term: string }) => `${entry.code}|${entry.term}`;
  const before = new Map(prev.entries.map((entry) => [key(entry), entry.status]));
  // A new "matriculado" row is just the next enrolment, not news.
  return next.entries
    .filter((entry) => entry.status !== 'matriculado' && before.get(key(entry)) !== entry.status)
    .map((entry) => ({ courseCode: entry.code, courseName: entry.name, kind: 'transcript', status: entry.status }));
}

export function diffSync(prev: SyncSnapshot | null, next: SyncSnapshot): Change[] {
  if (!prev) return [];
  return [...semesterChanges(prev.semester, next.semester), ...transcriptChanges(prev.transcript, next.transcript)];
}

export interface NowItem {
  courseCode: string;
  /** The text starts with it, so the screen can set the name apart. */
  courseName: string;
  tone: Exclude<RiskTone, 'ok'> | 'news';
  text: string;
}

export const MAX_NOW_ITEMS = 3;
/** A needed grade from here up is worth a warning even though it is still reachable. */
export const HIGH_NEEDED_GRADE = 8;

const tenth = (value: number): string => value.toFixed(1).replace('.', ',');
const hundredth = (value: number): string => value.toFixed(2).replace('.', ',');
const sentence = (courseName: string, text: string): string => `${courseName}: ${text}.`;

function classesLeftText(classesLeft: number): string {
  if (classesLeft === 0) return 'não pode faltar mais nenhuma aula';
  return `só pode faltar mais ${classesLeft} ${classesLeft === 1 ? 'aula' : 'aulas'}`;
}

function pendingTarget(course: SemesterCourse): string {
  const pendingEvaluations = course.evaluations.filter((evaluation) => evaluation.grade === null);
  return pendingEvaluations.length === 1 ? `na ${evaluationLabel(pendingEvaluations[0]!.index)}` : 'nas avaliações que faltam';
}

function gradeRiskText(course: SemesterCourse, projection: Projection): { text: string; direct: boolean } | 'lost' | null {
  if (projection.kind === 'finalImpossible') return 'lost';
  if (projection.kind === 'pending') {
    if (projection.directImpossible) return { text: 'passar direto não dá mais; vai para a final', direct: false };
    if (projection.neededForDirect !== null && projection.neededForDirect >= HIGH_NEEDED_GRADE) {
      return { text: `precisa de ${tenth(projection.neededForDirect)} ${pendingTarget(course)}`, direct: true };
    }
  }
  if (projection.kind === 'final' && projection.needed >= HIGH_NEEDED_GRADE) {
    return { text: `vai para a final e precisa de ${tenth(projection.needed)} nela`, direct: false };
  }
  return null;
}

function riskItem(course: SemesterCourse, curriculum: Curriculum | null): NowItem | null {
  if (course.posted) return null;
  const item = (tone: NowItem['tone'], text: string): NowItem => ({
    courseCode: course.code,
    courseName: course.name,
    tone,
    text: sentence(course.name, text),
  });

  const presence = attendance(course.absences, curriculum ? courseHours(curriculum, course.code) : null);
  if (presence.tone === 'danger') return item('danger', 'passou do limite de faltas');
  const projection = projectGrade(course);
  // With the final graded the term is over, so the classes left no longer matter.
  if (projection.kind === 'finalTaken') {
    if (projection.passed) return null;
    return item('danger', `ficou com média final ${hundredth(projection.finalMean)}, abaixo de ${FINAL_PASS_MEAN}`);
  }
  const gradeRisk = gradeRiskText(course, projection);
  if (gradeRisk === 'lost') return item('danger', 'não dá mais para aprovar, nem com 10 na final');

  const attendanceRisk = presence.tone === 'warning' && presence.classesLeft !== null ? classesLeftText(presence.classesLeft) : null;
  if (attendanceRisk && gradeRisk) return item('warning', `${attendanceRisk} e ${gradeRisk.text}`);
  if (attendanceRisk) return item('warning', attendanceRisk);
  if (gradeRisk) return item('warning', gradeRisk.direct ? `${gradeRisk.text} para passar direto` : gradeRisk.text);
  return null;
}

function changeBody(change: Change): string {
  switch (change.kind) {
    case 'grade':
      return change.from === null
        ? `saiu a ${change.label} (${tenth(change.to)})`
        : `a ${change.label} mudou de ${tenth(change.from)} para ${tenth(change.to)}`;
    case 'evaluationAdded':
      return `nova avaliação ${change.label} (peso ${Number.isInteger(change.weight) ? change.weight : tenth(change.weight)})`;
    case 'absences':
      return change.from === null ? `${change.to} faltas lançadas` : `faltas foram de ${change.from} para ${change.to}`;
    case 'final':
      return `saiu a prova final (${tenth(change.to)})`;
    case 'posted':
      return 'lançada no histórico';
    case 'transcript':
      return `entrou no histórico como ${STATUS_LABELS[change.status].toLowerCase()}`;
  }
}

export function changeText(change: Change): string {
  return sentence(change.courseName, changeBody(change));
}

export function nowItems(semester: Semester, curriculum: Curriculum | null, changes: readonly Change[]): NowItem[] {
  const risks = semester.courses.flatMap((course) => riskItem(course, curriculum) ?? []);
  const ordered = [...risks.filter((item) => item.tone === 'danger'), ...risks.filter((item) => item.tone === 'warning')];
  const seenNews = new Set<string>();
  for (const change of changes) {
    if (seenNews.has(change.courseCode)) continue;
    seenNews.add(change.courseCode);
    ordered.push({ courseCode: change.courseCode, courseName: change.courseName, tone: 'news', text: changeText(change) });
  }
  return ordered.slice(0, MAX_NOW_ITEMS);
}
