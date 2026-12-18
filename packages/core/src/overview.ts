import { projectCr } from './cr';
import { forecastGraduation, type Forecast } from './forecast';
import { pendingInsights, timelineInsights } from './insights';
import type { Curriculum, Transcript } from './schemas';
import { isCompleted, isFailed, isInProgress } from './status';
import { isEnade } from './suggestions';
import { addTerms, compareTerms, nextTerm } from './terms';

type HoursByKind = { optativa: number; eletiva: number; extensao: number; aacc: number };

export interface GraduationVerdict {
  /** The earliest term the mandatory path allows, with everything else done alongside it. */
  earliestTerm: string | null;
  /** The term the remaining hours take at the student's average pace. */
  paceTerm: string | null;
  idealTerm: string | null;
  maxTerm: string | null;
  enrolled: number;
  /** Mandatory courses still to take once the current enrolments are approved. */
  mandatoryAfter: { code: string; name: string; hours: number }[];
  /** Hours still missing outside the mandatory path once the current enrolments are approved. */
  hoursAfter: HoursByKind;
}

export function graduationVerdict(c: Curriculum, t: Transcript, forecast: Forecast = forecastGraduation(c, t)): GraduationVerdict {
  const timeline = timelineInsights(c, t, forecast);
  const pending = pendingInsights(c, t);
  const enrolled = t.entries.filter((e) => isInProgress(e.status) && !isEnade(e.code));
  const enrolledHours = (category: string) => enrolled.filter((e) => e.category === category).reduce((s, e) => s + (e.hours ?? 0), 0);
  const hoursAfter: HoursByKind = {
    optativa: Math.max(0, pending.hours.optativa - enrolledHours('optativa')),
    eletiva: Math.max(0, pending.hours.eletiva - enrolledHours('eletiva')),
    extensao: Math.max(0, pending.hours.extensao - enrolledHours('extensao')),
    aacc: pending.hours.aacc,
  };
  const mandatoryAfter = forecast.terms.flatMap((term) => term.courses.map(({ code, name, hours }) => ({ code, name, hours })));
  const current = timeline.currentTerm;
  const anythingAfter = mandatoryAfter.length > 0 || Object.values(hoursAfter).some((hours) => hours > 0);
  const earliestTerm = forecast.graduationTerm ?? (current === null ? null : anythingAfter ? nextTerm(current) : current);
  return {
    earliestTerm,
    paceTerm: timeline.paceTerm,
    idealTerm: t.admissionTerm ? addTerms(t.admissionTerm, c.requirements.minPeriods - 1) : null,
    maxTerm: timeline.maxTerm,
    enrolled: enrolled.length,
    mandatoryAfter,
    hoursAfter,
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

