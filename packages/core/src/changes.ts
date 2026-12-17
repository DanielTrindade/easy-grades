import type { Curriculum, Status, Transcript } from './schemas';
import type { Semester, SemesterCourse } from './semester-schemas';
import { DIRECT_PASS_MEAN, attendance, courseHours, projectGrade } from './semester';
import { STATUS_LABELS } from './status';

interface ChangeSubject {
  courseCode: string;
  courseName: string;
}

export type Change = ChangeSubject &
  (
    | { kind: 'grade'; label: string; to: number }
    | { kind: 'evaluationAdded'; label: string; weight: number }
    | { kind: 'absences'; from: number; to: number }
    | { kind: 'final'; to: number }
    | { kind: 'posted' }
    | { kind: 'transcript'; status: Status }
  );

export interface SyncSnapshot {
  semester: Semester | null;
  transcript: Transcript;
}

const evaluationLabel = (index: number): string => `P${index}`;

function courseChanges(prev: SemesterCourse, next: SemesterCourse): Change[] {
  const subject = { courseCode: next.code, courseName: next.name };
  const changes: Change[] = [];
  const before = new Map(prev.evaluations.map((evaluation) => [evaluation.index, evaluation]));

  for (const evaluation of next.evaluations) {
    const old = before.get(evaluation.index);
    const label = evaluationLabel(evaluation.index);
    if (evaluation.grade !== null && evaluation.grade !== old?.grade) {
      changes.push({ ...subject, kind: 'grade', label, to: evaluation.grade });
    } else if (!old && evaluation.grade === null) {
      changes.push({ ...subject, kind: 'evaluationAdded', label, weight: evaluation.weight });
    }
  }
  if (next.absences !== null && next.absences !== prev.absences) {
    changes.push({ ...subject, kind: 'absences', from: prev.absences ?? 0, to: next.absences });
  }
  // A student exempt from the final gets the exercise mean copied into PF; only a different PF is a real exam.
  if (next.pf !== null && next.pf !== prev.pf && next.pf !== next.mee) {
    changes.push({ ...subject, kind: 'final', to: next.pf });
  }
  if (next.posted && !prev.posted) changes.push({ ...subject, kind: 'posted' });
  return changes;
}

function semesterChanges(prev: Semester | null, next: Semester | null): Change[] {
  if (!prev || !next || prev.year !== next.year || prev.period !== next.period) return [];
  const before = new Map(prev.courses.map((course) => [course.code, course]));
  return next.courses.flatMap((course) => {
    const old = before.get(course.code);
    return old ? courseChanges(old, course) : [];
  });
}

function transcriptChanges(prev: Transcript, next: Transcript): Change[] {
  const key = (entry: { code: string; term: string }) => `${entry.code}|${entry.term}`;
  const before = new Map(prev.entries.map((entry) => [key(entry), entry.status]));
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
  tone: 'warning' | 'danger' | 'news';
  text: string;
}

export const MAX_NOW_ITEMS = 3;

const tenth = (value: number): string => value.toFixed(1).replace('.', ',');

function classesLeftText(classesLeft: number): string {
  if (classesLeft === 0) return 'não pode faltar mais nenhuma aula';
  return `só pode faltar mais ${classesLeft} ${classesLeft === 1 ? 'aula' : 'aulas'}`;
}

function pendingTarget(course: SemesterCourse): string {
  const pendingEvaluations = course.evaluations.filter((evaluation) => evaluation.grade === null);
  return pendingEvaluations.length === 1 ? `na ${evaluationLabel(pendingEvaluations[0]!.index)}` : 'nas avaliações que faltam';
}

function riskItem(course: SemesterCourse, curriculum: Curriculum | null): NowItem | null {
  if (course.posted) return null;
  const subject = `${course.name}:`;
  const presence = attendance(course.absences, curriculum ? courseHours(curriculum, course.code) : null);
  if (presence.tone === 'danger') return { courseCode: course.code, tone: 'danger', text: `${subject} passou do limite de faltas.` };

  const projection = projectGrade(course);
  if (projection.kind === 'finalImpossible') {
    return { courseCode: course.code, tone: 'danger', text: `${subject} não dá mais para aprovar, nem com 10 na final.` };
  }

  const attendanceRisk = presence.tone === 'warning' && presence.classesLeft !== null ? classesLeftText(presence.classesLeft) : null;
  let gradeRisk: string | null = null;
  if (projection.kind === 'pending' && projection.neededForDirect !== null && projection.neededForDirect >= DIRECT_PASS_MEAN) {
    gradeRisk = `precisa de ${tenth(projection.neededForDirect)} ${pendingTarget(course)}`;
  } else if (projection.kind === 'final' && projection.needed >= DIRECT_PASS_MEAN) {
    gradeRisk = `vai para a final e precisa de ${tenth(projection.needed)} nela`;
  }

  if (attendanceRisk && gradeRisk) return { courseCode: course.code, tone: 'warning', text: `${subject} ${attendanceRisk} e ${gradeRisk}.` };
  if (attendanceRisk) return { courseCode: course.code, tone: 'warning', text: `${subject} ${attendanceRisk}.` };
  if (gradeRisk) {
    const suffix = projection.kind === 'pending' ? ' para passar direto' : '';
    return { courseCode: course.code, tone: 'warning', text: `${subject} ${gradeRisk}${suffix}.` };
  }
  return null;
}

export function changeText(change: Change): string {
  const subject = `${change.courseName}:`;
  switch (change.kind) {
    case 'grade':
      return `${subject} saiu a ${change.label} (${tenth(change.to)}).`;
    case 'evaluationAdded':
      return `${subject} nova avaliação ${change.label} (peso ${Number.isInteger(change.weight) ? change.weight : tenth(change.weight)}).`;
    case 'absences':
      return `${subject} faltas foram de ${change.from} para ${change.to}.`;
    case 'final':
      return `${subject} saiu a prova final (${tenth(change.to)}).`;
    case 'posted':
      return `${subject} lançada no histórico.`;
    case 'transcript':
      return `${subject} entrou no histórico como ${STATUS_LABELS[change.status].toLowerCase()}.`;
  }
}

export function nowItems(semester: Semester, curriculum: Curriculum | null, changes: readonly Change[]): NowItem[] {
  const risks = semester.courses.flatMap((course) => riskItem(course, curriculum) ?? []);
  const ordered = [...risks.filter((item) => item.tone === 'danger'), ...risks.filter((item) => item.tone === 'warning')];
  const seenNews = new Set<string>();
  for (const change of changes) {
    if (seenNews.has(change.courseCode)) continue;
    seenNews.add(change.courseCode);
    ordered.push({ courseCode: change.courseCode, tone: 'news', text: changeText(change) });
  }
  return ordered.slice(0, MAX_NOW_ITEMS);
}
