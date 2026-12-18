import { formatTerm } from '@easy-grades/core';
import { buildColumns, type ColumnKind, type PathColumn, type PathInput } from './path-columns';
import { Flag } from 'lucide-react';
import { useId, type CSSProperties } from 'react';
import { Card } from '@/components/Card';
import { formatHours, formatShortTerm } from '@/lib/format';
import { cn } from '@/lib/utils';

const MAX_STAGGER_STEPS = 10;

function describe(column: PathColumn): string | null {
  const term = formatTerm(column.term);
  const failed = column.failed > 0 ? ` e ${formatHours(column.failed)} reprovadas` : '';
  switch (column.kind) {
    case 'done':
      return `${term}: ${formatHours(column.hours)} aprovadas${failed}`;
    case 'now':
      return `${term}: ${formatHours(column.hours)} em curso`;
    case 'plan':
      return `${term}: ${formatHours(column.hours)} para se formar`;
    case 'pace':
      return `${term}: formatura no ritmo de hoje`;
    case 'empty':
      return null;
  }
}

const BAR: Record<ColumnKind, string> = {
  done: 'bg-pen',
  now: 'band-hatch ring-[1.5px] ring-pen ring-inset',
  plan: 'bg-pen-tint ring-[1.5px] ring-pen ring-inset',
  pace: 'ring-[1.5px] ring-field ring-inset',
  empty: 'ring-1 ring-hairline ring-inset',
};

interface PathChartProps extends PathInput {
  reveal: boolean;
}

export function PathChart({ reveal, ...input }: PathChartProps) {
  const headingId = useId();
  const columns = buildColumns(input);
  if (columns.length === 0) return null;
  const { verdict } = input;
  const top = Math.max(...columns.map((column) => column.hours + column.failed), 1);
  const height = (hours: number) => (hours / top) * 100;
  const summary = columns.map(describe).filter(Boolean).join('; ');
  const grid = { gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` };
  const flagTerm = verdict.earliestTerm;

  return (
    <Card className="p-5 md:p-6">
      <section aria-labelledby={headingId}>
        <h2 id={headingId} className="text-title3">
          Caminho até a formatura
        </h2>
        <p className="mt-1 text-subhead text-ink-muted text-pretty">
          Horas cursadas em cada período, do ingresso ao fim. Optativas além do exigido entram aqui, mas não no percentual.
        </p>
        <div role="img" aria-label={summary} data-reveal={reveal || undefined} className="mt-5 grid h-40 items-end gap-1" style={grid}>
          {columns.map((column, index) => (
            <div key={column.term} className="flex h-full flex-col justify-end">
              {column.kind === 'plan' && column.term === flagTerm && <Flag aria-hidden className="mx-auto mb-0.5 size-3.5 text-pen-ink" />}
              {(column.kind === 'done' || column.kind === 'now' || column.kind === 'plan') && (
                <span className="mb-0.5 text-center text-caption text-ink-muted tabular-nums">{column.hours}</span>
              )}
              <span
                aria-hidden
                data-kind={column.kind}
                className="path-bar flex flex-col justify-end"
                style={{ height: `${column.kind === 'empty' ? 4 : Math.max(4, height(column.hours + column.failed))}%`, '--i': Math.min(index, MAX_STAGGER_STEPS) } as CSSProperties}
              >
                {column.failed > 0 && (
                  <span className="block rounded-t-[6px] bg-danger/70" style={{ height: `${(column.failed / (column.hours + column.failed)) * 100}%` }} />
                )}
                <span className={cn('block flex-1 rounded-b-[3px]', column.failed > 0 ? '' : 'rounded-t-[6px]', BAR[column.kind])} />
              </span>
            </div>
          ))}
        </div>
        <div aria-hidden className="mt-1.5 grid gap-1 text-center text-caption text-ink-muted" style={grid}>
          {columns.map((column) => {
            const mark = column.term === verdict.idealTerm ? 'ideal' : column.term === verdict.maxTerm ? 'máximo' : null;
            return (
              <span key={column.term} className={cn(mark && 'text-pen-ink')}>
                <span className="block font-semibold text-ink">{column.period}º</span>
                {mark ?? formatShortTerm(column.term)}
              </span>
            );
          })}
        </div>
        <ul aria-hidden className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-caption text-ink-muted">
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-pen" />
            aprovadas
          </li>
          {columns.some((c) => c.failed > 0) && (
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px] bg-danger/70" />
              reprovadas
            </li>
          )}
          {columns.some((c) => c.kind === 'now') && (
            <li className="flex items-center gap-1.5">
              <span className="band-hatch size-2.5 rounded-[3px] ring-1 ring-pen ring-inset" />
              em curso
            </li>
          )}
          {flagTerm && columns.some((c) => c.kind === 'plan') && (
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px] bg-pen-tint ring-1 ring-pen ring-inset" />
              para se formar em {formatShortTerm(flagTerm)}
            </li>
          )}
          {columns.some((c) => c.kind === 'pace') && (
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px] ring-1 ring-field ring-inset" />
              no ritmo de hoje
            </li>
          )}
        </ul>
      </section>
    </Card>
  );
}
