import { DIRECT_PASS_MEAN, earlyApproval, weightedMean, type PlannedEvaluation, type SemesterCourse } from '@easy-grades/core';
import { CircleCheck, Target, TriangleAlert, X } from 'lucide-react';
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
import {
  courseOutlook,
  projectionLines,
  tenth,
  weightText,
  type AttendanceSummary,
  type SummaryTone,
} from './projection-copy';
import { TONE_TEXT } from './tone';
import { ToneIcon } from './ToneIcon';

const MAX_EVALUATIONS = 10;

interface CourseDetailSheetProps {
  open: boolean;
  course: SemesterCourse;
  hours: number | null;
  planned: readonly PlannedEvaluation[];
  onPlannedChange: (course: SemesterCourse, items: PlannedEvaluation[]) => void;
  counted: boolean;
  onCount: (counted: boolean) => void;
  onOpenChange: (open: boolean) => void;
  returnFocusRef: RefObject<HTMLElement | null>;
}

export function CourseDetailSheet({
  open,
  course,
  hours,
  planned,
  onPlannedChange,
  counted,
  onCount,
  onOpenChange,
  returnFocusRef,
}: CourseDetailSheetProps) {
  const description = [course.code, course.classGroup, hours === null ? null : `${hours} h`].filter(Boolean).join(' · ');
  return (
    <DetentSheet open={open} onOpenChange={onOpenChange} title={course.name} description={description} initialDetent="large" returnFocusRef={returnFocusRef}>
      <CourseDetail course={course} hours={hours} planned={planned} onPlannedChange={onPlannedChange} counted={counted} onCount={onCount} />
    </DetentSheet>
  );
}

interface CourseDetailProps {
  course: SemesterCourse;
  hours: number | null;
  planned: readonly PlannedEvaluation[];
  onPlannedChange: (course: SemesterCourse, items: PlannedEvaluation[]) => void;
  counted: boolean;
  onCount: (counted: boolean) => void;
}

function CourseDetail({ course, hours, planned, onPlannedChange, counted, onCount }: CourseDetailProps) {
  const { presence, grade, projection, overLimit } = courseOutlook(course, hours, planned);
  const reachable = projection.kind === 'pending' && !projection.directImpossible && !projection.guaranteed && !overLimit;
  const canPlan = !course.posted && projection.kind !== 'finalTaken' && course.evaluations.length + planned.length < MAX_EVALUATIONS;

  return (
    <div className="grid gap-5 pb-4">
      <SummaryCards course={course} presence={presence} />
      <EvaluationList
        course={course}
        planned={planned}
        needed={reachable ? projection.neededForDirect : null}
        onRemove={(index) => onPlannedChange(course, planned.filter((_, position) => position !== index))}
      />
      <ProjectionNote lines={projectionLines(course, planned, projection, overLimit)} tone={grade.tone} />
      <CountAsApproved approval={earlyApproval(course, hours)} counted={counted} onCount={onCount} />
      {canPlan && <PlannedForm onAdd={(weight) => onPlannedChange(course, [...planned, { weight }])} />}
    </div>
  );
}

interface SummaryCardsProps {
  course: SemesterCourse;
  presence: AttendanceSummary;
}

function SummaryCards({ course, presence }: SummaryCardsProps) {
  const { limit } = presence;
  const mean = weightedMean(course.evaluations);
  const graded = course.evaluations.filter((evaluation) => evaluation.grade !== null).length;
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="grid content-start gap-1 rounded-group bg-surface p-3.5">
        <p className="text-caption text-ink-muted">Faltas</p>
        <p className={cn('flex items-baseline gap-1.5 heading-ink text-title2 tabular-nums', TONE_TEXT[presence.tone])}>
          <ToneIcon tone={presence.tone} className="size-4 self-center" />
          {course.absences ?? '—'}
          {limit !== null && course.absences !== null && <span className="text-subhead text-ink-muted"> de {limit}</span>}
        </p>
        {presence.used !== null && presence.total !== null && <AbsenceDots used={presence.used} total={presence.total} tone={presence.tone} />}
        <p className="text-footnote text-ink-muted">{presence.text}</p>
      </div>
      <div className="grid content-start gap-1 rounded-group bg-surface p-3.5">
        <p className="text-caption text-ink-muted">Média das avaliações</p>
        <p className="heading-ink text-title2 tabular-nums">{mean === null ? '—' : tenth(mean)}</p>
        <p className="text-footnote text-ink-muted">
          {graded} de {course.evaluations.length} notas lançadas
        </p>
      </div>
    </div>
  );
}

interface EvaluationListProps {
  course: SemesterCourse;
  planned: readonly PlannedEvaluation[];
  needed: number | null;
  onRemove: (index: number) => void;
}

function EvaluationList({ course, planned, needed, onRemove }: EvaluationListProps) {
  // Planned evaluations have no identity beyond their place in the list, which is also how they are named.
  const plannedRows = planned.map((item, index) => ({ item, index, label: `Prevista ${index + 1}` }));
  return (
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
            onClick={() => onRemove(index)}
          >
            <X aria-hidden />
          </Button>
        </ListGroupRow>
      ))}
      {course.pf !== null && <ResultRow label="Prova final" value={course.pf} />}
      {course.mf !== null && <ResultRow label="Média final" value={course.mf} />}
    </ListGroup>
  );
}

function ResultRow({ label, value }: { label: string; value: number }) {
  return (
    <ListGroupRow>
      <span className="flex-1 text-callout font-semibold">{label}</span>
      <span className="heading-ink text-headline tabular-nums">{formatGrade(value)}</span>
    </ListGroupRow>
  );
}

function ProjectionNote({ lines, tone }: { lines: string[]; tone: SummaryTone }) {
  return (
    <div className="grid gap-1.5 rounded-group bg-surface p-4">
      {lines.map((line, index) =>
        index === 0 ? (
          <p key={line} className={cn('flex gap-1.5 text-callout', TONE_TEXT[tone])}>
            <ToneIcon tone={tone} className="mt-1" />
            {line}
          </p>
        ) : (
          <p key={line} className="text-footnote text-ink-muted">
            {line}
          </p>
        ),
      )}
    </div>
  );
}

interface CountAsApprovedProps {
  approval: { grade: number } | null;
  counted: boolean;
  onCount: (counted: boolean) => void;
}

function CountAsApproved({ approval, counted, onCount }: CountAsApprovedProps) {
  if (!approval) return null;
  const grade = formatGrade(approval.grade);
  return (
    <div className="grid gap-3 rounded-group bg-surface p-4">
      <p className="flex gap-1.5 text-callout">
        <CircleCheck aria-hidden className={cn('mt-1 size-3.5 shrink-0', counted ? 'text-pen-ink' : 'text-success')} />
        {counted
          ? `Contando como aprovada, com ${grade}, nas horas, no progresso e no CR, até o e-Campus efetivar.`
          : `As notas já garantem a aprovação, com ${grade}. O e-Campus ainda não efetivou.`}
      </p>
      <Button variant="outline" className="h-11 justify-self-start" onClick={() => onCount(!counted)}>
        {counted ? 'Desfazer' : 'Contar como aprovada'}
      </Button>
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
      {hard ? <TriangleAlert aria-hidden className="size-3.5" /> : <Target aria-hidden className="size-3.5" />}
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
