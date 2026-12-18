import { formatTerm } from '@easy-grades/core';
import { CircleCheck } from 'lucide-react';
import { Card } from '@/components/Card';
import { ListGroup, ListGroupRow } from '@/components/ListGroup';
import { formatHours, pluralize, toTitleCase } from '@/lib/format';
import type { Analysis } from '@/lib/use-analysis';

const categories = [
  ['optativa', 'Optativas'],
  ['eletiva', 'Eletivas'],
  ['aacc', 'Atividades complementares'],
  ['extensao', 'Extensão'],
] as const;

export function GraduationPath({ forecast }: { forecast: Analysis['forecast'] }) {
  const { terms, unschedulable, pendingHours } = forecast;
  return (
    <section aria-labelledby="caminho" className="grid gap-4">
      <h2 id="caminho" className="text-title2">
        Caminho até a formatura
      </h2>
      <div className="grid items-start gap-5 md:grid-cols-[1.2fr_1fr] md:gap-6">
        <div className="grid gap-1.5">
          <h3 className="px-4 font-sans text-footnote font-semibold tracking-normal font-stretch-normal">
            Previsão de obrigatórias
          </h3>
          <Card className="grid gap-3">
            {terms.length > 0 ? (
              <ol>
                {terms.map((term) => (
                  <li
                    key={term.term}
                    className="relative pl-6 not-last:pb-5 not-last:before:absolute not-last:before:h-full not-last:before:top-2.5 not-last:before:left-[5px] not-last:before:border-l not-last:before:border-hairline"
                  >
                    <span
                      aria-hidden
                      className="absolute top-1 left-0 size-3 rounded-full border-2 border-pen bg-surface"
                    />
                    <p className="flex flex-wrap items-baseline justify-between gap-x-2 tabular-nums">
                      <span className="heading-ink text-callout">{formatTerm(term.term)}</span>
                      <span className="text-footnote text-ink-muted">
                        {pluralize(term.credits, 'crédito', 'créditos')}
                      </span>
                    </p>
                    <p className="mt-1 text-subhead text-pretty text-ink-muted">
                      {term.courses.map((c) => toTitleCase(c.name)).join(', ')}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              unschedulable.length === 0 && (
                <p className="text-subhead text-ink-muted">
                  Nenhuma obrigatória pendente além das que estão em curso.
                </p>
              )
            )}
            {unschedulable.length > 0 && (
              <p className="text-subhead text-danger">
                Não conseguimos encaixar {unschedulable.join(', ')}: os pré-requisitos não aparecem no
                currículo.
              </p>
            )}
          </Card>
        </div>
        <ListGroup heading="Horas que faltam nas outras categorias" headingLevel={3}>
          {categories.map(([key, label]) => (
            <ListGroupRow key={key} className="justify-between text-subhead">
              {label}
              {pendingHours[key] === 0 ? (
                <span className="flex items-center gap-1 text-footnote text-ink-muted">
                  <CircleCheck aria-hidden className="size-4 text-success" /> Completas
                </span>
              ) : (
                <span className="heading-ink shrink-0 tabular-nums">{formatHours(pendingHours[key])}</span>
              )}
            </ListGroupRow>
          ))}
        </ListGroup>
      </div>
    </section>
  );
}
