import type { Semester } from '@easy-grades/core';
import { Gauge } from 'lucide-react';
import { Card } from '@/components/Card';

interface SemesterScreenProps {
  semester: Semester | null;
}

export function SemesterScreen({ semester }: SemesterScreenProps) {
  if (!semester) {
    return (
      <Card className="grid justify-items-start gap-2 p-5">
        <Gauge aria-hidden className="size-6 text-pen-ink" />
        <p className="text-body">Entre com o e-Campus para ver notas e faltas do semestre.</p>
      </Card>
    );
  }
  return null;
}
