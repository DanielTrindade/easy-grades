import type { Curriculum } from './schemas';
import type { Evaluation, SemesterCourse } from './semester-schemas';

/** Res. 023/2017-CONSEPE, art. 8º: at most 25% of the course load in absences. */
export const ABSENCE_SHARE_LIMIT = 0.25;
/** Each missed class adds two absences (two class hours). */
export const ABSENCES_PER_CLASS = 2;
export const WARNING_CLASSES_LEFT = 2;
/** Res. 023/2017-CONSEPE, art. 10: MEE ≥ 8 passes without the final exam. */
export const DIRECT_PASS_MEAN = 8;
export const FINAL_PASS_MEAN = 5;
export const MAX_GRADE = 10;
// Weights such as 1.5x make exact thresholds land a few ulps off (8 becomes 7.999…).
const EPSILON = 1e-9;

export type RiskTone = 'ok' | 'warning' | 'danger';

export interface Attendance {
  absences: number | null;
  limit: number | null;
  classesLeft: number | null;
  tone: RiskTone;
}

export function attendance(absences: number | null, hours: number | null): Attendance {
  const limit = hours === null ? null : Math.floor(ABSENCE_SHARE_LIMIT * hours);
  if (limit === null || absences === null) return { absences, limit, classesLeft: null, tone: 'ok' };

  const classesLeft = Math.max(0, Math.floor((limit - absences) / ABSENCES_PER_CLASS));
  const tone = absences > limit ? 'danger' : classesLeft <= WARNING_CLASSES_LEFT ? 'warning' : 'ok';
  return { absences, limit, classesLeft, tone };
}

export function courseHours(curriculum: Curriculum, code: string): number | null {
  return curriculum.courses.find((course) => course.code === code)?.hours.total ?? null;
}

export type PlannedEvaluation = Pick<Evaluation, 'weight'>;

interface Tally {
  gradedWeight: number;
  gradedTotal: number;
  pendingWeight: number;
}

function tally(evaluations: readonly Evaluation[], planned: readonly PlannedEvaluation[] = []): Tally {
  const result: Tally = { gradedWeight: 0, gradedTotal: 0, pendingWeight: 0 };
  for (const { weight, grade } of evaluations) {
    if (grade === null) {
      result.pendingWeight += weight;
    } else {
      result.gradedWeight += weight;
      result.gradedTotal += weight * grade;
    }
  }
  for (const { weight } of planned) {
    // A planned evaluation is typed by the student; a non-positive weight would cancel a real pending one.
    if (Number.isFinite(weight) && weight > 0) result.pendingWeight += weight;
  }
  return result;
}

export function weightedMean(evaluations: readonly Evaluation[]): number | null {
  const { gradedWeight, gradedTotal } = tally(evaluations);
  return gradedWeight === 0 ? null : gradedTotal / gradedWeight;
}

export type Projection =
  | { kind: 'posted' }
  | { kind: 'waiting' }
  | { kind: 'direct' }
  | { kind: 'final'; needed: number }
  | { kind: 'finalImpossible' }
  | { kind: 'finalTaken'; finalGrade: number | null; finalMean: number; passed: boolean }
  | {
      kind: 'pending';
      mean: number | null;
      neededForDirect: number | null;
      directImpossible: boolean;
      guaranteed: boolean;
    };

export function ceilTenth(value: number): number {
  // `+ 0` turns the -0 that Math.ceil returns for tiny negatives into 0.
  return Math.ceil((value - EPSILON) * 10) / 10 + 0;
}

export function projectGrade(course: SemesterCourse, planned: readonly PlannedEvaluation[] = []): Projection {
  if (course.posted) return { kind: 'posted' };

  const { gradedWeight, gradedTotal, pendingWeight } = tally(course.evaluations, planned);
  const computedMean = gradedWeight === 0 ? null : gradedTotal / gradedWeight;
  // The MEE the e-Campus publishes is the one it applies, and the one it copies into PF for an exempt student.
  const mee = course.mee ?? computedMean;
  // The e-Campus shows PF and MF as soon as the final is graded, before the course reaches the transcript; an
  // evaluation column left empty or one the student planned no longer matters then.
  if (mee !== null && mee < DIRECT_PASS_MEAN - EPSILON) {
    if (course.mf !== null) return finalTaken(course.pf, course.mf);
    if (course.pf !== null) return finalTaken(course.pf, (2 * mee + course.pf) / 3);
  }
  if (pendingWeight > 0) {
    const needed = (DIRECT_PASS_MEAN * (gradedWeight + pendingWeight) - gradedTotal) / pendingWeight;
    const directImpossible = needed > MAX_GRADE + EPSILON;
    const rounded = directImpossible ? null : Math.max(0, ceilTenth(needed));
    return { kind: 'pending', mean: computedMean, neededForDirect: rounded, directImpossible, guaranteed: rounded === 0 };
  }
  if (mee === null) return { kind: 'waiting' };

  if (mee >= DIRECT_PASS_MEAN - EPSILON) return { kind: 'direct' };
  // MF = (2·MEE + PF) / 3 ≥ 5, so PF ≥ 15 − 2·MEE.
  const needed = 3 * FINAL_PASS_MEAN - 2 * mee;
  if (needed > MAX_GRADE + EPSILON) return { kind: 'finalImpossible' };
  return { kind: 'final', needed: Math.max(0, ceilTenth(needed)) };
}

function finalTaken(finalGrade: number | null, finalMean: number): Projection {
  // The e-Campus prints MF with two decimals; a computed one is rounded the same way before it is compared.
  const shown = Math.round(finalMean * 100) / 100;
  return { kind: 'finalTaken', finalGrade, finalMean: shown, passed: shown >= FINAL_PASS_MEAN - EPSILON };
}
