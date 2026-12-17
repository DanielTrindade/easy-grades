import type { RiskTone } from '@easy-grades/core';
import { cn } from '@/lib/utils';

const FILLED: Record<RiskTone, string> = { ok: 'bg-ink', warning: 'bg-warning', danger: 'bg-danger' };

interface AbsenceDotsProps {
  used: number;
  total: number;
  tone: RiskTone;
  className?: string;
}

/** One dot per class the student may miss; the filled ones were already missed. */
export function AbsenceDots({ used, total, tone, className }: AbsenceDotsProps) {
  return (
    <span role="img" aria-label={`${used} de ${total} aulas que pode faltar`} className={cn('flex flex-wrap gap-1', className)}>
      {Array.from({ length: total }, (_, index) => (
        <span key={index} className={cn('size-1.5 rounded-full', index < used ? FILLED[tone] : 'bg-hairline')} />
      ))}
    </span>
  );
}
