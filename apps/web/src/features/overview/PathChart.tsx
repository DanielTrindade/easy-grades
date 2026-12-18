import { addTerms, formatTerm, termIndex, type GraduationVerdict, type TermHours } from '@easy-grades/core';
import { Flag } from 'lucide-react';
import { useId, type CSSProperties } from 'react';
import { Card } from '@/components/Card';
import { formatHours } from '@/lib/format';
import { cn } from '@/lib/utils';

type ColumnKind = 'done' | 'now' | 'plan' | 'pace' | 'empty';

interface Column {
  term: string;
  period: number;
  kind: ColumnKind;
  hours: number;
}

interface PathChartProps {
  terms: TermHours[];
  verdict: GraduationVerdict;
  admissionTerm: string | null;
  currentTerm: string | null;
  /** Hours a term adds at the student's pace, for the outline of the pace term. */
  avgHoursPerTerm: number;
  reveal: boolean;
}

const shortTerm = (term: string) => formatTerm(term).slice(2);

export function buildColumns({ terms, verdict, admissionTerm, currentTerm, avgHoursPerTerm }: Omit<PathChartProps, 'reveal'>): Column[] {
  const first = admissionTerm ?? terms[0]?.term ?? null;
  if (first === null || currentTerm === null) return [];
  const ends = [currentTerm, verdict.earliestTerm, verdict.idealTerm, verdict.paceTerm].filter((t): t is string => t !== null);
  const last = Math.max(...ends.map(termIndex));
  const cap = verdict.maxTerm === null ? last : Math.min(last, termIndex(verdict.maxTerm));
  const byTerm = new Map(terms.map((row) => [row.term, row]));
  const plannedHours =
    verdict.mandatoryAfter.reduce((sum, course) => sum + course.hours, 0) +
    verdict.hoursAfter.optativa +
    verdict.hoursAfter.eletiva +
    verdict.hoursAfter.extensao;
  const columns: Column[] = [];
  for (let index = termIndex(first), period = 1; index <= cap; index++, period++) {
    const term = addTerms(first, period - 1);
    const row = byTerm.get(term);
    let kind: ColumnKind = 'empty';
    let hours = 0;
    if (term === currentTerm) {
      kind = 'now';
      hours = (row?.enrolled ?? 0) + (row?.approved ?? 0);
    } else if (termIndex(term) < termIndex(currentTerm)) {
      kind = 'done';
      hours = row?.approved ?? 0;
    } else if (term === verdict.earliestTerm) {
      kind = 'plan';
      hours = plannedHours;
    } else if (term === verdict.paceTerm) {
      kind = 'pace';
      hours = avgHoursPerTerm;
    }
    columns.push({ term, period, kind, hours });
  }
  return columns;
}

const BAR: Record<ColumnKind, string> = {
  done: 'bg-pen',
  now: 'band-hatch ring-[1.5px] ring-pen ring-inset',
  plan: 'bg-pen-tint ring-[1.5px] ring-pen ring-inset',
  pace: 'ring-[1.5px] ring-field ring-inset',
  empty: 'ring-1 ring-hairline ring-inset',
};

export function PathChart({ reveal, ...input }: PathChartProps) {
  const headingId = useId();
  const columns = buildColumns(input);
  if (columns.length === 0) return null;
  const top = Math.max(...columns.map((column) => column.hours), 1);
  const { verdict } = input;
  const summary = columns
    .filter((column) => column.kind !== 'empty')
    .map((column) => {
      const term = formatTerm(column.term);
      if (column.kind === 'now') return `${term}: ${formatHours(column.hours)} em curso`;
      if (column.kind === 'plan') return `${term}: ${formatHours(column.hours)} para se formar`;
      if (column.kind === 'pace') return `${term}: formatura no ritmo de hoje`;
      return `${term}: ${formatHours(column.hours)} aprovadas`;
    })
    .join('; ');

  return (
    <Card className="p-5 md:p-6">
      <section aria-labelledby={headingId}>
        <h2 id={headingId} className="text-title3">
          Caminho até a formatura
        </h2>
        <p className="mt-1 text-subhead text-ink-muted">Horas aprovadas em cada período, do ingresso ao fim.</p>
        <div role="img" aria-label={summary} data-reveal={reveal || undefined} className="mt-5 grid h-40 items-end gap-1" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
          {columns.map((column, index) => (
            <div key={column.term} className="flex h-full flex-col justify-end">
              {column.kind === 'plan' && <Flag aria-hidden className="mx-auto mb-0.5 size-3.5 text-pen-ink" />}
              {column.kind !== 'empty' && column.kind !== 'pace' && (
                <span className="mb-0.5 text-center text-caption text-ink-muted tabular-nums">{column.hours}</span>
              )}
              <span
                aria-hidden
                data-kind={column.kind}
                className={cn('path-bar block rounded-t-[6px] rounded-b-[3px]', BAR[column.kind])}
                style={{ height: `${column.kind === 'empty' ? 6 : Math.max(6, (column.hours / top) * 100)}%`, '--i': index } as CSSProperties}
              />
            </div>
          ))}
        </div>
        <div aria-hidden className="mt-1.5 grid gap-1 text-center text-caption text-ink-muted" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
          {columns.map((column) => (
            <span key={column.term} className={cn(column.term === verdict.idealTerm && 'text-pen-ink')}>
              <span className="block font-semibold text-ink">{column.period}º</span>
              {column.term === verdict.idealTerm ? 'ideal' : shortTerm(column.term)}
            </span>
          ))}
        </div>
        <ul aria-hidden className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-caption text-ink-muted">
          <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-pen" />aprovadas</li>
          <li className="flex items-center gap-1.5"><span className="band-hatch size-2.5 rounded-[3px] ring-1 ring-pen ring-inset" />em curso</li>
          {verdict.earliestTerm && columns.some((c) => c.kind === 'plan') && (
            <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-pen-tint ring-1 ring-pen ring-inset" />para se formar em {shortTerm(verdict.earliestTerm)}</li>
          )}
          {columns.some((c) => c.kind === 'pace') && (
            <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] ring-1 ring-field ring-inset" />no ritmo de hoje</li>
          )}
        </ul>
      </section>
    </Card>
  );
}
