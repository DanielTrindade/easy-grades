import type { CategoryProgress, GraduationVerdict, RequirementKey } from '@easy-grades/core';
import { BookOpen, CalendarDays, CircleCheck, CirclePlus, PenLine, Users, type LucideIcon } from 'lucide-react';
import { ListGroup, ListGroupRow } from '@/components/ListGroup';
import { Button } from '@/components/ui/button';
import { listNames } from '@/features/semester/projection-copy';
import { formatHours, formatOneDecimal, pluralize, toTitleCase } from '@/lib/format';

const ICONS: Record<RequirementKey, LucideIcon> = {
  obrigatoria: BookOpen,
  optativa: CirclePlus,
  eletiva: CirclePlus,
  aacc: PenLine,
  extensao: Users,
};

const ORDER: RequirementKey[] = ['obrigatoria', 'extensao', 'aacc', 'eletiva', 'optativa'];

interface RemainingListProps {
  categories: CategoryProgress[];
  verdict: GraduationVerdict;
  /** Hours the student registered as AACC that the coordination has not posted yet. */
  registeredAaccHours: number;
  onRegisterAacc: (opener: HTMLElement) => void;
}

function detail(key: RequirementKey, category: CategoryProgress, verdict: GraduationVerdict, registered: number) {
  const left = category.requiredHours - category.doneHours;
  if (left <= 0) return 'Completas.';
  switch (key) {
    case 'obrigatoria': {
      const names = verdict.mandatoryAfter.map((course) => toTitleCase(course.name));
      if (names.length === 0) return 'Só as deste semestre.';
      return names.length > 3
        ? `Depois deste semestre: ${pluralize(names.length, 'disciplina', 'disciplinas')}.`
        : `Depois deste semestre: ${listNames(names)}.`;
    }
    case 'extensao': {
      const enrolled = left - verdict.hoursAfter.extensao;
      return enrolled > 0 ? `${formatHours(enrolled)} em curso; depois delas, faltam ${formatHours(verdict.hoursAfter.extensao)}.` : null;
    }
    case 'aacc':
      return registered > 0 ? `${formatHours(registered)} registradas por você, ainda não lançadas.` : 'Nenhuma registrada.';
    default: {
      const enrolled = left - verdict.hoursAfter[key];
      return enrolled > 0 ? `${formatHours(enrolled)} em curso.` : null;
    }
  }
}

export function RemainingList({ categories, verdict, registeredAaccHours, onRegisterAacc }: RemainingListProps) {
  const rows = ORDER.flatMap((key) => categories.filter((category) => category.key === key));
  const missing = rows.reduce((sum, category) => sum + Math.max(0, category.requiredHours - category.doneHours), 0);
  const required = rows.reduce((sum, category) => sum + category.requiredHours, 0);
  const sorted = [...rows].sort((a, b) => Number(a.doneHours >= a.requiredHours) - Number(b.doneHours >= b.requiredHours));

  return (
    <div className="grid gap-4">
      <ListGroup heading="O que falta" meta={`${formatHours(missing)} de ${formatHours(required)}`}>
        {sorted.map((category) => {
          const left = Math.max(0, category.requiredHours - category.doneHours);
          const complete = left === 0;
          const Icon = complete ? CircleCheck : ICONS[category.key];
          const text = detail(category.key, category, verdict, registeredAaccHours);
          return (
            <ListGroupRow key={category.key} className="items-start">
              <span
                aria-hidden
                className={complete ? 'mt-0.5 grid size-8 shrink-0 place-items-center rounded-[9px] bg-success-tint text-success' : 'mt-0.5 grid size-8 shrink-0 place-items-center rounded-[9px] bg-muted text-ink-muted'}
              >
                <Icon className="size-4" />
              </span>
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="text-callout font-semibold">{category.label}</span>
                {text && <span className="text-footnote text-ink-muted text-pretty">{text}</span>}
                {category.key === 'obrigatoria' && !complete && verdict.mandatoryAfter.length > 0 && (
                  <a href="#/fluxograma" className="w-fit text-footnote font-semibold text-pen-ink underline-offset-2 hover:underline">
                    Ver no fluxograma
                  </a>
                )}
                {category.key === 'aacc' && !complete && (
                  <button
                    type="button"
                    onClick={(event) => onRegisterAacc(event.currentTarget)}
                    className="-mx-1 w-fit rounded-full px-1 text-left text-footnote font-semibold text-pen-ink outline-none focus-visible:ring-3 focus-visible:ring-ring/50 hover:underline"
                  >
                    Registrar atividade
                  </button>
                )}
                {!complete && (
                  <span aria-hidden className="mt-1.5 block h-1 overflow-hidden rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-pen" style={{ width: `${category.percent}%` }} />
                  </span>
                )}
              </span>
              <span className="shrink-0 text-right text-footnote text-ink-muted">
                {complete ? (
                  <>
                    <span className="block heading-ink text-callout text-ink tabular-nums">{formatHours(category.requiredHours)}</span>
                    completas
                  </>
                ) : (
                  <>
                    <span className="block heading-ink text-callout text-ink tabular-nums">{formatHours(left)}</span>
                    {category.key === 'aacc' ? 'a cumprir' : 'a cursar'}
                  </>
                )}
                <span className="sr-only">, {formatOneDecimal(category.percent)}% feito</span>
              </span>
            </ListGroupRow>
          );
        })}
      </ListGroup>
      <Button asChild variant="accent" size="lg" className="h-12 w-full">
        <a href="#/planejamento">
          <CalendarDays aria-hidden data-icon="inline-start" className="size-5" />
          <span className="text-headline">Montar o próximo semestre</span>
        </a>
      </Button>
    </div>
  );
}
