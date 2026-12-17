import type { SemesterCourse } from '@easy-grades/core';
import { ChevronRight } from 'lucide-react';
import { ListGroupRow } from '@/components/ListGroup';
import { cn } from '@/lib/utils';
import { AbsenceDots } from './AbsenceDots';
import type { AttendanceSummary, GradeSummary } from './projection-copy';
import { TONE_TEXT } from './tone';
import { ToneIcon } from './ToneIcon';

interface CourseRowProps {
  course: SemesterCourse;
  presence: AttendanceSummary;
  grade: GradeSummary;
  unseen: boolean;
  onOpen: (opener: HTMLElement) => void;
}

export function CourseRow({ course, presence, grade, unseen, onOpen }: CourseRowProps) {
  return (
    <ListGroupRow className="py-0 pr-0">
      <button
        type="button"
        onClick={(event) => onOpen(event.currentTarget)}
        className="grid w-full gap-2 rounded-r-group py-3 pr-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-pen hover:bg-ink/[0.03]"
      >
        <span className="flex items-center gap-2">
          {unseen && (
            <>
              <span aria-hidden className="size-2 shrink-0 rounded-full bg-pen" />
              <span className="sr-only">novidade</span>
            </>
          )}
          <span data-slot="course-name" className="min-w-0 flex-1 truncate text-headline">
            {course.name}
          </span>
          <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-muted" />
        </span>
        <span className="grid grid-cols-2 gap-4">
          <span className="grid content-start gap-1">
            <span className="text-caption text-ink-muted">Faltas</span>
            {presence.used !== null && presence.total !== null && (
              <AbsenceDots used={presence.used} total={presence.total} tone={presence.tone} />
            )}
            <span className={cn('flex items-center gap-1 text-footnote', TONE_TEXT[presence.tone])}>
              <ToneIcon tone={presence.tone} />
              {presence.text}
            </span>
          </span>
          <span className="grid content-start gap-1">
            <span className="text-caption text-ink-muted">Nota</span>
            <span className={cn('flex items-center gap-1 text-footnote', TONE_TEXT[grade.tone])}>
              <ToneIcon tone={grade.tone} />
              <span>
                {grade.mean !== null && <span className="heading-ink tabular-nums">{grade.mean}</span>}
                {grade.mean !== null && ' · '}
                {grade.text}
              </span>
            </span>
          </span>
        </span>
      </button>
    </ListGroupRow>
  );
}
