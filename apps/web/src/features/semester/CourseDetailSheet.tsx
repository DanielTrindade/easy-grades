import { DIRECT_PASS_MEAN, attendance, projectGrade, type PlannedEvaluation, type Projection, type SemesterCourse } from '@easy-grades/core';
import { Target, X } from 'lucide-react';
import { useId, useState, type FormEvent, type RefObject } from 'react';
import { DetentSheet } from '@/components/DetentSheet';
import { ListGroup, ListGroupRow } from '@/components/ListGroup';
import { ATTENTION_STYLE } from '@/components/state-style';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatGrade } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AbsenceDots } from './AbsenceDots';
import { attendanceSummary, gradeSummary, pendingTarget } from './projection-copy';
import { TONE_TEXT } from './tone';

const MAX_EVALUATIONS = 10;
const tenth = (value: number): string => value.toFixed(1).replace('.', ',');
const weightText = (weight: number): string => (Number.isInteger(weight) ? String(weight) : tenth(weight));

function projectionLines(course: SemesterCourse, planned: readonly PlannedEvaluation[], projection: Projection): string[] {
  const final = 'vai para a final e precisa de 15 − 2 × MEE nela.';
  switch (projection.kind) {
    case 'posted':
      return ['A nota já está no histórico.'];
    case 'waiting':
      return ['Ainda sem notas lançadas.'];
    case 'direct':
      return [`Passou direto, com média ${tenth(DIRECT_PASS_MEAN)} ou mais.`];
    case 'final':
      return [`Vai para a final e precisa de ${tenth(projection.needed)} nela.`];
    case 'finalImpossible':
      return ['Não dá mais para aprovar, nem com 10 na final.'];
    case 'pending':
      if (projection.guaranteed) return ['Passa direto mesmo sem nota nas que faltam.'];
      if (projection.directImpossible) return [`Passar direto não dá mais; ${final}`];
      return [
        `Para passar direto (média 8): ${tenth(projection.neededForDirect!)} ${pendingTarget(course, planned)}.`,
        `Se não chegar a 8, ${final}`,
      ];
  }
}

interface CourseDetailSheetProps {
  open: boolean;
  course: SemesterCourse;
  hours: number | null;
  planned: readonly PlannedEvaluation[];
  onPlannedChange: (course: SemesterCourse, items: PlannedEvaluation[]) => void;
  onOpenChange: (open: boolean) => void;
  returnFocusRef: RefObject<HTMLElement | null>;
}

export function CourseDetailSheet({ open, course, hours, planned, onPlannedChange, onOpenChange, returnFocusRef }: CourseDetailSheetProps) {
  const description = [course.code, course.classGroup, hours === null ? null : `${hours} h`].filter(Boolean).join(' · ');
  return (
    <DetentSheet open={open} onOpenChange={onOpenChange} title={course.name} description={description} initialDetent="large" returnFocusRef={returnFocusRef}>
      <CourseDetail course={course} hours={hours} planned={planned} onPlannedChange={onPlannedChange} />
    </DetentSheet>
  );
}

interface CourseDetailProps {
  course: SemesterCourse;
  hours: number | null;
  planned: readonly PlannedEvaluation[];
  onPlannedChange: (course: SemesterCourse, items: PlannedEvaluation[]) => void;
}

function CourseDetail({ course, hours, planned, onPlannedChange }: CourseDetailProps) {
  const presence = attendanceSummary(course.absences, hours);
  const grade = gradeSummary(course, planned);
  const projection = projectGrade(course, planned);
  const needed = projection.kind === 'pending' && !projection.directImpossible && !projection.guaranteed ? projection.neededForDirect : null;
  const graded = course.evaluations.filter((evaluation) => evaluation.grade !== null).length;
  const { limit } = attendance(course.absences, hours);
  // Planned evaluations have no identity beyond their place in the list, which is also how they are named.
  const plannedRows = planned.map((item, index) => ({ item, index, label: `Prevista ${index + 1}` }));

  return (
    <div className="grid gap-5 pb-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="grid content-start gap-1 rounded-group bg-surface p-3.5">
          <p className="text-caption text-ink-muted">Faltas</p>
          <p className={cn('heading-ink text-title2 tabular-nums', TONE_TEXT[presence.tone])}>
            {course.absences ?? '—'}
            {limit !== null && course.absences !== null && <span className="text-subhead text-ink-muted"> de {limit}</span>}
          </p>
          {presence.used !== null && presence.total !== null && <AbsenceDots used={presence.used} total={presence.total} tone={presence.tone} />}
          <p className="text-footnote text-ink-muted">{presence.text}</p>
        </div>
        <div className="grid content-start gap-1 rounded-group bg-surface p-3.5">
          <p className="text-caption text-ink-muted">Média hoje</p>
          <p className="heading-ink text-title2 tabular-nums">{grade.mean ?? '—'}</p>
          <p className="text-footnote text-ink-muted">
            {graded} de {course.evaluations.length} notas lançadas
          </p>
        </div>
      </div>

      <ListGroup heading="Avaliações" headingLevel={3} meta="média ponderada pelos pesos">
        {course.evaluations.map((evaluation) => (
          <ListGroupRow key={evaluation.index}>
            <span className="grid flex-1">
              <span className="text-callout font-semibold">P{evaluation.index}</span>
              <span className="text-footnote text-ink-muted">
                peso {weightText(evaluation.weight)}
                {evaluation.grade === null && ' · ainda sem nota'}
              </span>
            </span>
            {evaluation.grade !== null ? (
              <span className="heading-ink text-headline tabular-nums">{formatGrade(evaluation.grade)}</span>
            ) : (
              needed !== null && <NeededBadge needed={needed} />
            )}
          </ListGroupRow>
        ))}
        {plannedRows.map(({ item, index, label }) => (
          <ListGroupRow key={label}>
            <span className="grid flex-1">
              <span className="text-callout font-semibold">{label}</span>
              <span className="text-footnote text-ink-muted">peso {weightText(item.weight)} · prevista por você</span>
            </span>
            {needed !== null && <NeededBadge needed={needed} />}
            <Button
              variant="ghost"
              size="icon"
              className="size-11 text-ink-muted"
              aria-label={`Remover ${label.toLowerCase()}`}
              onClick={() => onPlannedChange(course, planned.filter((_, position) => position !== index))}
            >
              <X aria-hidden />
            </Button>
          </ListGroupRow>
        ))}
        {course.pf !== null && (
          <ListGroupRow>
            <span className="flex-1 text-callout font-semibold">Prova final</span>
            <span className="heading-ink text-headline tabular-nums">{formatGrade(course.pf)}</span>
          </ListGroupRow>
        )}
        {course.mf !== null && (
          <ListGroupRow>
            <span className="flex-1 text-callout font-semibold">Média final</span>
            <span className="heading-ink text-headline tabular-nums">{formatGrade(course.mf)}</span>
          </ListGroupRow>
        )}
      </ListGroup>

      <div className="grid gap-1.5 rounded-group bg-surface p-4">
        {projectionLines(course, planned, projection).map((line, index) => (
          <p key={line} className={index === 0 ? cn('text-callout', TONE_TEXT[grade.tone]) : 'text-footnote text-ink-muted'}>
            {line}
          </p>
        ))}
      </div>

      {!course.posted && course.evaluations.length + planned.length < MAX_EVALUATIONS && (
        <PlannedForm onAdd={(weight) => onPlannedChange(course, [...planned, { weight }])} />
      )}
    </div>
  );
}

function NeededBadge({ needed }: { needed: number }) {
  const hard = needed >= DIRECT_PASS_MEAN;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-footnote font-semibold',
        hard ? ATTENTION_STYLE.badge : 'border-hairline text-ink',
      )}
    >
      <Target aria-hidden className="size-3.5" />
      precisa {tenth(needed)}
    </span>
  );
}

function PlannedForm({ onAdd }: { onAdd: (weight: number) => void }) {
  const id = useId();
  const [weight, setWeight] = useState('1');
  const value = Number(weight.replace(',', '.'));
  const valid = Number.isFinite(value) && value > 0 && value <= 100;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid) return;
    onAdd(value);
    setWeight('1');
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-2">
      <p className="text-footnote text-ink-muted">
        O professor ainda não cadastrou todas? Adicione as que faltam para a projeção contar com elas. Elas somem quando o e-Campus
        cadastrar uma nova.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="grid flex-1 gap-1.5">
          <Label htmlFor={`${id}-weight`} className="text-subhead">
            Peso da avaliação prevista
          </Label>
          <Input
            id={`${id}-weight`}
            inputMode="decimal"
            className="h-11"
            value={weight}
            onChange={(event) => setWeight(event.target.value)}
            aria-invalid={valid ? undefined : true}
          />
        </div>
        <Button type="submit" variant="outline" className="h-11" disabled={!valid}>
          Adicionar avaliação prevista
        </Button>
      </div>
    </form>
  );
}
