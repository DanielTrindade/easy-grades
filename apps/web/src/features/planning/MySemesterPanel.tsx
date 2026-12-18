import type { TermCr } from '@easy-grades/core';
import { ChevronDown, Lock, X } from 'lucide-react';
import { lazy, Suspense, useId } from 'react';
import { ListGroupRow } from '@/components/ListGroup';
import { Button } from '@/components/ui/button';
import { formatCr, pluralize, toTitleCase } from '@/lib/format';
import { CreditMeter } from './CreditMeter';
import { GradeInput } from './GradeInput';

const ProjectionChart = lazy(() => import('./ProjectionChart'));

export interface ChosenCourse {
  code: string;
  name: string;
  credits: number;
  grade: number;
  /** A prerequisite is not approved (or in progress, if counted): the course stays listed but is left out of the projection. */
  pending: boolean;
}

export interface InProgressCourse {
  code: string;
  name: string;
  grade: number;
}

export interface MySemesterPanelProps {
  chosen: readonly ChosenCourse[];
  credits: number;
  minCredits: number;
  maxCredits: number;
  inProgress: readonly InProgressCourse[];
  currentCr: number | null;
  projected: number | null;
  scenarios: { best: number | null; worst: number | null };
  history: TermCr[];
  projectedTerm: string | null;
  onGradeChange: (group: 'current' | 'next', code: string, grade: number) => void;
  onRemove: (code: string) => void;
  onUseSuggestion: () => void;
}

/**
 * The content of "Meu semestre". It renders in the side column on large screens and inside the bottom sheet below lg.
 * No inner scroll: the panel grows with the page.
 */
export function MySemesterPanel({
  chosen,
  credits,
  minCredits,
  maxCredits,
  inProgress,
  currentCr,
  projected,
  scenarios,
  history,
  projectedTerm,
  onGradeChange,
  onRemove,
  onUseSuggestion,
}: MySemesterPanelProps) {
  // Two copies of the panel must never share ids, so every id here is prefixed with this one.
  const id = useId();
  const change =
    projected !== null && currentCr !== null
      ? (Math.round(projected * 1000) - Math.round(currentCr * 1000)) / 1000
      : null;
  return (
    <div className="@container grid min-w-0 gap-4">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 tabular-nums">
          <div aria-live="polite" aria-atomic="true">
            <p className="text-subhead font-medium">CR projetado</p>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="heading-ink text-[2.25rem] leading-tight text-pen-ink">
                {formatCr(projected)}
              </span>
              {change !== null && change !== 0 && (
                <span className="text-footnote font-semibold text-ink-muted">
                  {change > 0 ? '+' : '−'}
                  {formatCr(Math.abs(change))}
                </span>
              )}
            </div>
          </div>
          <div className="pb-1 text-right">
            <p className="text-footnote text-ink-muted">Hoje {formatCr(currentCr)}</p>
            <p className="heading-ink text-headline">{pluralize(credits, 'crédito', 'créditos')}</p>
          </div>
        </div>
        <CreditMeter credits={credits} min={minCredits} max={maxCredits} />
      </div>

      <section aria-labelledby={`${id}-escolhidas`} className="grid gap-2">
        <h3 id={`${id}-escolhidas`} className="text-headline">
          Escolhidas <span className="font-normal text-ink-muted tabular-nums">({chosen.length})</span>
        </h3>
        {chosen.length === 0 ? (
          <p className="rounded-group bg-canvas p-4 text-subhead text-ink-muted">
            Nenhuma disciplina escolhida. Adicione pelo catálogo.
          </p>
        ) : (
          <ul className="rounded-group bg-canvas pl-3.5">
            {chosen.map((course) => (
              <ListGroupRow
                key={course.code}
                className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-2 py-3 @min-[25rem]:grid-cols-[1fr_auto_auto]"
              >
                <div className="grid min-w-0 gap-0.5 @max-[25rem]:col-span-2">
                  <p className="text-subhead leading-snug font-semibold text-pretty wrap-anywhere">
                    {toTitleCase(course.name)}
                  </p>
                  <p className="text-footnote text-ink-muted tabular-nums">
                    <span className="code-label">{course.code}</span> · {course.credits} cr
                  </p>
                  {course.pending && (
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink">
                      <Lock aria-hidden className="size-3.5 shrink-0 text-ink-muted" />
                      <span>
                        <span>Pré-requisito pendente</span> · fora da projeção
                      </span>
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor={`${id}-nota-${course.code}`}
                    className="text-footnote text-ink-muted @min-[25rem]:sr-only"
                  >
                    Nota
                  </label>
                  <GradeInput
                    id={`${id}-nota-${course.code}`}
                    courseName={toTitleCase(course.name)}
                    value={course.grade}
                    onChange={(grade) => onGradeChange('next', course.code, grade)}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="-mr-2 size-11 shrink-0 text-ink-muted"
                  aria-label={`Remover ${toTitleCase(course.name)} do semestre`}
                  onClick={() => onRemove(course.code)}
                >
                  <X aria-hidden />
                </Button>
              </ListGroupRow>
            ))}
          </ul>
        )}
      </section>

      <div className="divide-y divide-hairline">
        {inProgress.length > 0 && (
          <details className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-subhead font-semibold select-none">
              <span>
                Em curso agora{' '}
                <span className="font-normal text-ink-muted tabular-nums">({inProgress.length})</span>
              </span>
              <ChevronDown
                aria-hidden
                className="size-4 shrink-0 text-ink-muted transition-transform duration-200 ease-snap group-open:rotate-180 motion-reduce:transition-none"
              />
            </summary>
            <ul className="mt-1 divide-y divide-hairline border-t border-hairline">
              {inProgress.map((course) => (
                <li
                  key={course.code}
                  className="flex items-center gap-3 py-3 @max-[22rem]:flex-col @max-[22rem]:items-start"
                >
                  <p className="min-w-0 flex-1 text-subhead leading-snug wrap-anywhere">
                    {toTitleCase(course.name)}
                  </p>
                  <GradeInput
                    id={`${id}-atual-${course.code}`}
                    courseName={toTitleCase(course.name)}
                    value={course.grade}
                    onChange={(grade) => onGradeChange('current', course.code, grade)}
                  />
                </li>
              ))}
            </ul>
          </details>
        )}

        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-subhead font-semibold select-none">
            Ver projeção
            <ChevronDown
              aria-hidden
              className="size-4 shrink-0 text-ink-muted transition-transform duration-200 ease-snap group-open:rotate-180 motion-reduce:transition-none"
            />
          </summary>
          <div className="mt-2 grid gap-4">
            {scenarios.worst !== null && scenarios.best !== null && scenarios.worst !== scenarios.best ? (
              <dl className="grid grid-cols-2 gap-3 text-subhead text-ink-muted">
                <div>
                  <dt>Com nota 5 em todas</dt>
                  <dd className="heading-ink text-title3 text-ink tabular-nums">
                    {formatCr(scenarios.worst)}
                  </dd>
                </div>
                <div>
                  <dt>Com nota 10 em todas</dt>
                  <dd className="heading-ink text-title3 text-ink tabular-nums">
                    {formatCr(scenarios.best)}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-subhead text-ink-muted">
                Adicione disciplinas liberadas para simular seu CR.
              </p>
            )}
            {history.length > 0 && (
              <Suspense fallback={<div aria-hidden className="h-56 rounded-lg bg-muted/60" />}>
                <ProjectionChart history={history} projected={projected} projectedTerm={projectedTerm} />
              </Suspense>
            )}
            <p className="text-footnote text-pretty text-ink-muted">
              Disciplinas com pré-requisito pendente ficam de fora.
            </p>
          </div>
        </details>
      </div>
      <Button
        type="button"
        variant="accent"
        className="h-10 w-full max-md:h-11 pointer-coarse:h-11"
        onClick={onUseSuggestion}
      >
        Usar sugestão
      </Button>
    </div>
  );
}
