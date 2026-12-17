import type { Curriculum, Transcript } from './schemas';
import type { Semester, SemesterCourse } from './semester-schemas';
import { attendance, courseHours, projectGrade, weightedMean } from './semester';

export interface EarlyApproval {
  grade: number;
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

export function earlyApproval(course: SemesterCourse, hours: number | null): EarlyApproval | null {
  // Without the absences and the course load the absence limit cannot be checked, so the result is not settled.
  if (course.absences === null || hours === null) return null;
  if (attendance(course.absences, hours).tone === 'danger') return null;
  const projection = projectGrade(course);
  if (projection.kind === 'finalTaken') return projection.passed ? { grade: projection.finalMean } : null;
  if (projection.kind !== 'direct') return null;
  const mee = course.mee ?? weightedMean(course.evaluations);
  return mee === null ? null : { grade: round2(mee) };
}

// The transcript writes a regular term as "2026.2"; other periods have no row to match.
const transcriptTerm = (semester: Semester): string | null =>
  semester.period === '1' || semester.period === '2' ? `${semester.year}.${semester.period}` : null;

export function applyEarlyApprovals(
  transcript: Transcript,
  semester: Semester,
  curriculum: Curriculum,
  counted: ReadonlySet<string>,
): { transcript: Transcript; applied: ReadonlySet<string> } {
  const term = transcriptTerm(semester);
  const grades = new Map<string, number>();
  if (term !== null && semester.courseCode === transcript.courseCode) {
    for (const course of semester.courses) {
      if (!counted.has(course.code)) continue;
      const approval = earlyApproval(course, courseHours(curriculum, course.code));
      if (approval) grades.set(course.code, approval.grade);
    }
  }
  const applied = new Set<string>();
  const entries = transcript.entries.map((entry) => {
    const grade = grades.get(entry.code);
    if (grade === undefined || entry.term !== term || entry.status !== 'matriculado') return entry;
    applied.add(entry.code);
    return { ...entry, status: 'aprovado' as const, grade };
  });
  if (applied.size === 0) return { transcript, applied };
  // The e-Campus figures leave the counted courses out, so the computed ones take over.
  return { transcript: { ...transcript, officialCr: null, officialProgressPercent: null, entries }, applied };
}
