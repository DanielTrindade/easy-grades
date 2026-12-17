import { courseHours, earlyApproval } from '@easy-grades/core';
import { CircleCheck } from 'lucide-react';
import { useId } from 'react';
import { Card } from '@/components/Card';
import { CardCaption } from '@/components/CardCaption';
import { toTitleCase } from '@/lib/format';
import type { DatasetData } from '@/lib/storage';

interface CountedNoteProps {
  data: DatasetData;
  counted: ReadonlySet<string>;
  className?: string;
}

export function CountedNote({ data, counted, className }: CountedNoteProps) {
  const headingId = useId();
  const names = (data.semester?.courses ?? [])
    .filter((course) => counted.has(course.code) && earlyApproval(course, courseHours(data.curriculum, course.code)) !== null)
    .map((course) => toTitleCase(course.name));
  if (names.length === 0) return null;
  return (
    <Card className={className}>
      <section aria-labelledby={headingId} className="grid gap-2 p-5">
        <CardCaption id={headingId} icon={CircleCheck}>
          Contando antes da efetivação
        </CardCaption>
        <p className="text-subhead">
          {names.join(', ')} {names.length === 1 ? 'já entra' : 'já entram'} como aprovada{names.length === 1 ? '' : 's'} nas horas, no
          progresso e no CR, até o e-Campus efetivar.
        </p>
      </section>
    </Card>
  );
}
