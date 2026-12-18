import { projectCr } from './cr';
import { forecastGraduation, type Forecast } from './forecast';
import { pendingInsights, timelineInsights } from './insights';
import type { Curriculum, Transcript } from './schemas';
import { isCompleted, isFailed, isInProgress } from './status';
import { isEnade } from './suggestions';
import { addTerms, compareTerms, nextTerm } from './terms';

type TermBoundKind = 'optativa' | 'eletiva' | 'extensao';
type HoursByKind = Record<TermBoundKind | 'aacc', number>;
const TERM_BOUND: TermBoundKind[] = ['optativa', 'eletiva', 'extensao'];

export interface GraduationVerdict {
  /** The earliest term the mandatory path allows, with the other course hours taken alongside its last term. */
  earliestTerm: string | null;
  paceTerm: string | null;
  idealTerm: string | null;
  maxTerm: string | null;
  enrolled: number;
  enrolledHours: Record<TermBoundKind, number>;
  /** Mandatory courses still to take once the current enrolments are approved, unschedulable ones included. */
  mandatoryAfter: { code: string; name: string; hours: number }[];
  hoursAfter: HoursByKind;
  /** Hours per term on the way to the earliest term. AACC is not tied to a term, so it is left out. */
  plan: { term: string; hours: number }[];
}

export function graduationVerdict(c: Curriculum, t: Transcript, forecast: Forecast = forecastGraduation(c, t)): GraduationVerdict {
  const timeline = timelineInsights(c, t, forecast);
  const pending = pendingInsights(c, t);
  const enrolled = t.entries.filter((e) => isInProgress(e.status) && !isEnade(e.code));
  const enrolledHours = Object.fromEntries(
    TERM_BOUND.map((kind) => [kind, enrolled.filter((e) => e.category === kind).reduce((s, e) => s + (e.hours ?? 0), 0)]),
  ) as Record<TermBoundKind, number>;
  const hoursAfter = {
    ...Object.fromEntries(TERM_BOUND.map((kind) => [kind, Math.max(0, pending.hours[kind] - enrolledHours[kind])])),
    aacc: pending.hours.aacc,
  } as HoursByKind;
  const unschedulable = forecast.unschedulable.flatMap((code) =>
    c.courses.filter((course) => course.code === code).map((course) => ({ code, name: course.name, hours: course.hours.total })),
  );
  const mandatoryAfter = [
    ...forecast.terms.flatMap((term) => term.courses.map(({ code, name, hours }) => ({ code, name, hours }))),
    ...unschedulable,
  ];
  const termBound = TERM_BOUND.reduce((sum, kind) => sum + hoursAfter[kind], 0);
  const current = timeline.currentTerm;
  const plan = forecast.terms.map((term) => ({ term: term.term, hours: term.courses.reduce((s, course) => s + course.hours, 0) }));
  if (termBound > 0) {
    const last = plan.at(-1);
    if (last) last.hours += termBound;
    else if (current !== null) plan.push({ term: nextTerm(current), hours: termBound });
  }
  const earliestTerm = unschedulable.length > 0 ? null : (plan.at(-1)?.term ?? current);
  return {
    earliestTerm,
    paceTerm: timeline.paceTerm,
    idealTerm: t.admissionTerm ? addTerms(t.admissionTerm, c.requirements.minPeriods - 1) : null,
    maxTerm: timeline.maxTerm,
    enrolled: enrolled.length,
    enrolledHours,
    mandatoryAfter,
    hoursAfter,
    plan,
  };
}

export interface TermHours {
  term: string;
  approved: number;
  failed: number;
  enrolled: number;
}

export function termHours(t: Transcript): TermHours[] {
  const byTerm = new Map<string, TermHours>();
  for (const e of t.entries) {
    if (isEnade(e.code)) continue;
    const row = byTerm.get(e.term) ?? { term: e.term, approved: 0, failed: 0, enrolled: 0 };
    const hours = e.hours ?? 0;
    if (isCompleted(e.status)) row.approved += hours;
    else if (isFailed(e.status)) row.failed += hours;
    else if (isInProgress(e.status)) row.enrolled += hours;
    byTerm.set(e.term, row);
  }
  return [...byTerm.values()].sort((a, b) => compareTerms(a.term, b.term));
}

export interface CrTarget {
  /** Lowest average, in tenths, that reaches the target; 0 when any grade does. */
  needed: number | null;
  reachable: boolean;
}

const GRADE_STEPS = Array.from({ length: 101 }, (_, i) => i / 10);

// Walks the grades in tenths through the same CR the app shows, truncation included, instead of solving the
// average by hand and disagreeing with the displayed CR at the edges.
export function crTarget(t: Transcript, remainingHours: number, target: number): CrTarget {
  if (remainingHours <= 0) return { needed: null, reachable: false };
  const reaches = (grade: number) => (projectCr(t, [{ code: 'restante', hours: remainingHours, grade }]) ?? 0) >= target - 1e-9;
  const needed = GRADE_STEPS.find(reaches);
  return needed === undefined ? { needed: null, reachable: false } : { needed, reachable: true };
}

