import {
  EnrollmentSolicitationSchema,
  findOfferedClass,
  moveEnrollmentClass,
  offeredDisciplinesForPlan,
  removeEnrollmentClasses,
  toggleEnrollmentClass,
  type EnrollmentOffer,
  type EnrollmentSolicitation,
} from '@easy-grades/core';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { useId, type FormEvent } from 'react';
import { ListGroupRow } from '@/components/ListGroup';
import { ATTENTION_STYLE } from '@/components/state-style';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { pluralize, toTitleCase } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface EnrollmentClassPickerProps {
  offer: EnrollmentOffer;
  /** Codes chosen for next term in the plan; only these disciplines are listed. */
  plannedCodes: readonly string[];
  selected: readonly string[];
  validationCode: string;
  busy?: boolean;
  /** Labels for selected classes that are not in the current offer, e.g. a request from another course. */
  selectedLabels?: Readonly<Record<string, string>>;
  onSelectionChange: (selected: string[]) => void;
  onValidationCodeChange: (value: string) => void;
  onSubmit: (solicitation: EnrollmentSolicitation) => void;
}

function counterText(vacancies: number | null, requests: number | null): string | null {
  const parts: string[] = [];
  if (vacancies !== null) parts.push(pluralize(vacancies, 'vaga', 'vagas'));
  if (requests !== null) parts.push(pluralize(requests, 'solicitação', 'solicitações'));
  return parts.length > 0 ? parts.join(' · ') : null;
}

function classLabel(
  offer: EnrollmentOffer,
  classId: string,
  selectedLabels: Readonly<Record<string, string>> | undefined,
): string {
  const found = findOfferedClass(offer, classId);
  if (found) {
    return `${found.discipline.code} · ${toTitleCase(found.discipline.name)} · Turma ${found.enrollmentClass.classGroup}`;
  }
  const provided = selectedLabels?.[classId]?.trim();
  return provided || 'Turma fora da oferta atual';
}

export function EnrollmentClassPicker({
  offer,
  plannedCodes,
  selected,
  validationCode,
  busy = false,
  selectedLabels,
  onSelectionChange,
  onValidationCodeChange,
  onSubmit,
}: EnrollmentClassPickerProps) {
  const id = useId();
  const disciplines = offeredDisciplinesForPlan(offer, plannedCodes);
  const selectedIds = new Set(selected);
  const solicitation = EnrollmentSolicitationSchema.safeParse({ classes: selected, validationCode });
  const WarningIcon = ATTENTION_STYLE.icon;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy && solicitation.success) onSubmit(solicitation.data);
  }

  return (
    <form onSubmit={handleSubmit} aria-busy={busy} className="grid min-w-0 gap-6">
      <section aria-labelledby={`${id}-ofertadas`} className="grid min-w-0 gap-3">
        <div className="grid gap-0.5">
          <h2 id={`${id}-ofertadas`} className="text-headline">
            Turmas ofertadas
          </h2>
          <p className="text-footnote text-ink-muted">
            Período {offer.period} · curso {offer.courseCode}
          </p>
        </div>
        {disciplines.length === 0 ? (
          <p className="rounded-group bg-canvas p-4 text-subhead text-ink-muted">
            Nenhuma disciplina do planejamento está ofertada neste período.
          </p>
        ) : (
          disciplines.map((discipline) => (
            <div key={discipline.code} className="grid gap-2">
              <h3 className="flex flex-wrap items-baseline gap-x-2 text-subhead">
                <span className="code-label">{discipline.code}</span>
                <span className="font-semibold text-pretty">{toTitleCase(discipline.name)}</span>
              </h3>
              <ul className="rounded-group bg-canvas pl-3.5">
                {discipline.classes.map((enrollmentClass) => {
                  const checked = selectedIds.has(enrollmentClass.id);
                  const counters = counterText(enrollmentClass.vacancies, enrollmentClass.requests);
                  return (
                    <ListGroupRow key={enrollmentClass.id} className="gap-3">
                      <div className="flex min-h-11 flex-1 items-center gap-3">
                        <Checkbox
                          id={`${id}-turma-${enrollmentClass.id}`}
                          className="size-5"
                          checked={checked}
                          disabled={busy}
                          aria-label={`Selecionar turma ${enrollmentClass.classGroup} de ${discipline.code}`}
                          onCheckedChange={() =>
                            onSelectionChange(toggleEnrollmentClass(selected, enrollmentClass.id))
                          }
                        />
                        <Label
                          htmlFor={`${id}-turma-${enrollmentClass.id}`}
                          className="min-h-11 cursor-pointer items-center text-subhead font-normal"
                        >
                          Turma {enrollmentClass.classGroup}
                        </Label>
                      </div>
                      {counters && (
                        <span className="text-footnote text-ink-muted tabular-nums">{counters}</span>
                      )}
                    </ListGroupRow>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </section>

      <section aria-labelledby={`${id}-escolhidas`} className="grid min-w-0 gap-2">
        <h2 id={`${id}-escolhidas`} className="text-headline">
          Turmas escolhidas{' '}
          <span className="font-normal text-ink-muted tabular-nums">({selected.length})</span>
        </h2>
        {selected.length === 0 ? (
          <p className="rounded-group bg-canvas p-4 text-subhead text-ink-muted">Nenhuma turma escolhida.</p>
        ) : (
          <ol aria-label="Turmas escolhidas em ordem de prioridade" className="rounded-group bg-canvas pl-3.5">
            {selected.map((classId, index) => {
              const label = classLabel(offer, classId, selectedLabels);
              return (
                <ListGroupRow key={classId} className="gap-2">
                  <p className="min-w-0 flex-1 text-subhead text-pretty wrap-anywhere">
                    <span className="text-ink-muted tabular-nums">{index + 1}.</span> {label}
                  </p>
                  <div className="flex shrink-0 items-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11 text-ink-muted md:size-8 md:pointer-coarse:size-11"
                      disabled={busy || index === 0}
                      aria-label={`Subir prioridade de ${label}`}
                      onClick={() => onSelectionChange(moveEnrollmentClass(selected, classId, 'up'))}
                    >
                      <ArrowUp aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11 text-ink-muted md:size-8 md:pointer-coarse:size-11"
                      disabled={busy || index === selected.length - 1}
                      aria-label={`Descer prioridade de ${label}`}
                      onClick={() => onSelectionChange(moveEnrollmentClass(selected, classId, 'down'))}
                    >
                      <ArrowDown aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11 text-ink-muted md:size-8 md:pointer-coarse:size-11"
                      disabled={busy}
                      aria-label={`Remover ${label} da solicitação`}
                      onClick={() => onSelectionChange(removeEnrollmentClasses(selected, [classId]))}
                    >
                      <X aria-hidden />
                    </Button>
                  </div>
                </ListGroupRow>
              );
            })}
          </ol>
        )}
        <p className={cn('flex gap-2.5 rounded-group p-3.5 text-footnote', ATTENTION_STYLE.badge)}>
          <WarningIcon aria-hidden className={cn('mt-0.5 size-4 shrink-0', ATTENTION_STYLE.iconColor)} />
          <span>Efetivar no e-Campus cancela as solicitações anteriores ainda não processadas.</span>
        </p>
      </section>

      <div className="grid gap-2">
        <Label htmlFor={`${id}-codigo`} className="text-subhead">
          Código de validação
        </Label>
        <Input
          id={`${id}-codigo`}
          name="imagem"
          autoComplete="off"
          disabled={busy}
          value={validationCode}
          onChange={(event) => onValidationCodeChange(event.target.value)}
          className="h-11 md:h-9"
        />
        <Button
          type="submit"
          variant="accent"
          className="h-11 w-full"
          disabled={busy || !solicitation.success}
        >
          {busy ? 'Enviando…' : 'Efetivar solicitação'}
        </Button>
      </div>
    </form>
  );
}
