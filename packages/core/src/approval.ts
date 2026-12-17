import type { Curriculum, Transcript } from './schemas';
import type { Semester, SemesterCourse } from './semester-schemas';
import { attendance, courseHours, projectGrade, weightedMean } from './semester';

export function earlyApproval(course: SemesterCourse, hours: number | null): { grade: number } | null {
  if (attendance(course.absences, hours).tone === 'danger') return null;
  const projection = projectGrade(course);
  if (projection.kind === 'finalTaken') return projection.passed ? { grade: projection.finalMean } : null;
  if (projection.kind !== 'direct') return null;
  const mee = course.mee ?? weightedMean(course.evaluations);
  return mee === null ? null : { grade: mee };
}

export function withEarlyApprovals(
  transcript: Transcript,
  semester: Semester,
  curriculum: Curriculum,
  counted: ReadonlySet<string>,
): Transcript {
  const grades = new Map<string, number>();
  for (const course of semester.courses) {
    if (!counted.has(course.code)) continue;
    const approval = earlyApproval(course, courseHours(curriculum, course.code));
    if (approval) grades.set(course.code, approval.grade);
  }
  if (grades.size === 0) return transcript;
  return {
    ...transcript,
    // The e-Campus figures leave the counted courses out, so the computed ones take over.
    officialCr: null,
    officialProgressPercent: null,
    entries: transcript.entries.map((entry) => {
      const grade = grades.get(entry.code);
      return grade !== undefined && entry.status === 'matriculado' ? { ...entry, status: 'aprovado', grade } : entry;
    }),
  };
}
