import type { SemesterCourse } from '@easy-grades/core';
import { ChevronRight, CircleCheck } from 'lucide-react';
import { ListGroupRow } from '@/components/ListGroup';
import { cn } from '@/lib/utils';
import { AbsenceDots } from './AbsenceDots';
import { COUNTING_ROW, type AttendanceSummary, type GradeSummary } from './projection-copy';
import { TONE_TEXT } from './tone';
import { ToneIcon } from './ToneIcon';

interface CourseRowProps {
  course: SemesterCourse;
  presence: AttendanceSummary;
  grade: GradeSummary;
  unseen: boolean;
  counted: boolean;
  onOpen: (opener: HTMLElement) => void;
}

export function CourseRow({ course, presence, grade, unseen, counted, onOpen }: CourseRowProps) {
  return (
    <ListGroupRow className="py-0 pr-0">
      <button
        type="button"
        onClick={(event) => onOpen(event.currentTarget)}
        className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-2.5 rounded-r-group py-3 pr-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-pen hover:bg-ink/[0.03] lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)_auto] lg:items-center lg:gap-x-6"
      >
        <span className="flex min-w-0 items-start gap-2">
          {unseen && (
            <>
              <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-pen" />
              <span className="sr-only">novidade</span>
            </>
          )}
          <span data-slot="course-name" className="line-clamp-2 min-w-0 flex-1 text-headline text-pretty">
            {course.name}
          </span>
        </span>
        <ChevronRight aria-hidden className="mt-1 size-4 shrink-0 text-ink-muted lg:order-last lg:mt-0" />
        <span className="col-span-2 grid grid-cols-2 gap-4 lg:col-span-1">
          <span className="grid content-start gap-1">
            <span className="text-caption text-ink-muted">Faltas</span>
            <span className="flex min-h-5 items-center">
              {presence.used !== null && presence.total !== null ? (
                <AbsenceDots used={presence.used} total={presence.total} tone={presence.tone} />
              ) : (
                <span className="heading-ink text-headline leading-none">—</span>
              )}
            </span>
            <span className={cn('flex items-start gap-1 text-footnote', TONE_TEXT[presence.tone])}>
              <ToneIcon tone={presence.tone} className="mt-0.5" />
              {presence.text}
            </span>
          </span>
          <span className="grid content-start gap-1">
            <span className="text-caption text-ink-muted">Nota</span>
            <span className="flex min-h-5 items-center heading-ink text-headline leading-none tabular-nums">{grade.mean ?? '—'}</span>
            <span className={cn('flex items-start gap-1 text-footnote', TONE_TEXT[grade.tone])}>
              <ToneIcon tone={grade.tone} className="mt-0.5" />
              {grade.text}
            </span>
            {counted && (
              <span className="flex items-center gap-1 text-caption text-success">
                <CircleCheck aria-hidden className="size-3.5 shrink-0" />
                {COUNTING_ROW}
              </span>
            )}
          </span>
        </span>
      </button>
    </ListGroupRow>
  );
}
