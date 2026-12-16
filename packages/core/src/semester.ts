import type { Curriculum } from './schemas';
import type { Evaluation, SemesterCourse } from './semester-schemas';

export type Tone = 'ok' | 'warning' | 'danger';

export interface Attendance {
  absences: number;
  limit: number | null;
  classesLeft: number | null;
  tone: Tone;
}

export function attendance(absences: number | null, hours: number | null): Attendance {
  const knownAbsences = absences ?? 0;
  if (hours === null) {
    return { absences: knownAbsences, limit: null, classesLeft: null, tone: 'ok' };
  }

  const limit = Math.floor(0.25 * hours);
  const classesLeft = Math.max(0, Math.floor((limit - knownAbsences) / 2));
  const tone = knownAbsences > limit ? 'danger' : classesLeft <= 2 ? 'warning' : 'ok';
  return { absences: knownAbsences, limit, classesLeft, tone };
}

export function courseHours(curriculum: Curriculum, code: string): number | null {
  return curriculum.courses.find((course) => course.code === code)?.hours.total ?? null;
}

export function weightedMean(evaluations: Evaluation[]): number | null {
  const graded = evaluations.filter((evaluation) => evaluation.grade !== null);
  const totalWeight = graded.reduce((sum, evaluation) => sum + evaluation.weight, 0);
  if (totalWeight === 0) return null;
  return graded.reduce((sum, evaluation) => sum + evaluation.weight * (evaluation.grade ?? 0), 0) / totalWeight;
}

export type Projection =
  | { kind: 'posted' }
  | { kind: 'waiting' }
  | { kind: 'direct' }
  | { kind: 'final'; needed: number }
  | { kind: 'finalImpossible' }
  | {
      kind: 'pending';
      mean: number | null;
      neededForDirect: number | null;
      directImpossible: boolean;
      guaranteed: boolean;
    };

export function ceilTenth(value: number): number {
  return Math.ceil((value - 1e-10) * 10) / 10;
}

export function project(course: SemesterCourse, planned: { weight: number }[] = []): Projection {
  if (course.posted) return { kind: 'posted' };

  const pendingWeight =
    course.evaluations.reduce(
      (sum, evaluation) => sum + (evaluation.grade === null ? evaluation.weight : 0),
      0,
    ) + planned.reduce((sum, evaluation) => sum + evaluation.weight, 0);
  const gradedWeight = course.evaluations.reduce(
    (sum, evaluation) => sum + (evaluation.grade === null ? 0 : evaluation.weight),
    0,
  );
  const gradedTotal = course.evaluations.reduce(
    (sum, evaluation) => sum + (evaluation.grade === null ? 0 : evaluation.weight * evaluation.grade),
    0,
  );

  if (gradedWeight + pendingWeight === 0) return { kind: 'waiting' };

  const mean = weightedMean(course.evaluations);
  if (pendingWeight > 0) {
    const needed = (8 * (gradedWeight + pendingWeight) - gradedTotal) / pendingWeight;
    const directImpossible = needed > 10;
    return {
      kind: 'pending',
      mean,
      neededForDirect: directImpossible ? null : Math.max(0, ceilTenth(needed)),
      directImpossible,
      guaranteed: needed <= 0,
    };
  }

  if (mean === null) return { kind: 'waiting' };
  if (mean >= 8) return { kind: 'direct' };
  const needed = Math.max(0, 15 - 2 * mean);
  return needed > 10 ? { kind: 'finalImpossible' } : { kind: 'final', needed: ceilTenth(needed) };
}
