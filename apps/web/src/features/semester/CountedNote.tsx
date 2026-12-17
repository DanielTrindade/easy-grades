import type { Semester } from '@easy-grades/core';
import { CircleCheck } from 'lucide-react';
import { useId } from 'react';
import { Card } from '@/components/Card';
import { CardCaption } from '@/components/CardCaption';
import { toTitleCase } from '@/lib/format';
import { countedNoteText } from './projection-copy';

interface CountedNoteProps {
  semester: Semester | null;
  applied: ReadonlySet<string>;
  className?: string;
}

export function CountedNote({ semester, applied, className }: CountedNoteProps) {
  const headingId = useId();
  const names = (semester?.courses ?? []).filter((course) => applied.has(course.code)).map((course) => toTitleCase(course.name));
  if (names.length === 0) return null;
  return (
    <Card className={className}>
      <section aria-labelledby={headingId} className="grid gap-2 p-5">
        <CardCaption id={headingId} icon={CircleCheck}>
          Contando antes da efetivação
        </CardCaption>
        <p className="text-subhead">{countedNoteText(names)}</p>
      </section>
    </Card>
  );
}
