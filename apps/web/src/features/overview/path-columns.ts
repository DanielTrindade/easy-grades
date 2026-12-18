import { addTerms, termIndex, type GraduationVerdict, type TermHours } from '@easy-grades/core';

export type ColumnKind = 'done' | 'now' | 'plan' | 'pace' | 'empty';

export interface PathColumn {
  term: string;
  period: number;
  kind: ColumnKind;
  hours: number;
  failed: number;
}

export interface PathInput {
  terms: TermHours[];
  verdict: GraduationVerdict;
  admissionTerm: string | null;
  currentTerm: string | null;
  avgHoursPerTerm: number;
}

// Past the maximum the chart keeps two more terms, enough to show a pace or a forecast that overshoots it.
const OVERSHOOT = 2;

export function buildColumns({ terms, verdict, admissionTerm, currentTerm, avgHoursPerTerm }: PathInput): PathColumn[] {
  const first = admissionTerm ?? terms[0]?.term ?? null;
  if (first === null || currentTerm === null) return [];
  const planned = new Map(verdict.plan.map((step) => [step.term, step.hours]));
  const ends = [currentTerm, verdict.earliestTerm, verdict.idealTerm, verdict.paceTerm, ...planned.keys()].filter((t): t is string => t !== null);
  let last = Math.max(...ends.map(termIndex));
  if (verdict.maxTerm !== null) last = Math.min(last, termIndex(verdict.maxTerm) + OVERSHOOT);
  const byTerm = new Map(terms.map((row) => [row.term, row]));
  const columns: PathColumn[] = [];
  for (let period = 1; termIndex(addTerms(first, period - 1)) <= last; period++) {
    const term = addTerms(first, period - 1);
    const row = byTerm.get(term);
    const failed = row?.failed ?? 0;
    if (termIndex(term) < termIndex(currentTerm) || (term === currentTerm && (row?.enrolled ?? 0) === 0)) {
      columns.push({ term, period, kind: 'done', hours: row?.approved ?? 0, failed });
    } else if (term === currentTerm) {
      columns.push({ term, period, kind: 'now', hours: (row?.enrolled ?? 0) + (row?.approved ?? 0), failed });
    } else if (planned.has(term)) {
      columns.push({ term, period, kind: 'plan', hours: planned.get(term)!, failed: 0 });
    } else if (term === verdict.paceTerm) {
      columns.push({ term, period, kind: 'pace', hours: avgHoursPerTerm, failed: 0 });
    } else {
      columns.push({ term, period, kind: 'empty', hours: 0, failed: 0 });
    }
  }
  return columns;
}
