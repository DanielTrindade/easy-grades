import { changeText, type Change } from '@easy-grades/core';
import { Sparkles } from 'lucide-react';
import { useId } from 'react';
import { Card } from '@/components/Card';
import { formatShortDate, pluralize } from '@/lib/format';
import { cn } from '@/lib/utils';

const VISIBLE = 5;

interface ChangesCardProps {
  since: string;
  changes: readonly Change[];
  className?: string;
}

export function ChangesCard({ since, changes, className }: ChangesCardProps) {
  const headingId = useId();
  const hidden = changes.length - VISIBLE;
  return (
    <Card className={cn('p-5', className)}>
      <section aria-labelledby={headingId}>
        <h2 id={headingId} className="flex items-center gap-1.5 font-sans text-caption font-semibold tracking-normal font-stretch-normal text-pen-ink">
          <Sparkles aria-hidden className="size-4 shrink-0" />
          Novidades desde {formatShortDate(since)}
        </h2>
        <ul className="mt-2 grid">
          {[...new Set(changes.slice(0, VISIBLE).map(changeText))].map((text) => (
            <li key={text} className="border-hairline py-2 text-subhead not-first:border-t">
              {text}
            </li>
          ))}
        </ul>
        {hidden > 0 && <p className="mt-1 text-footnote text-ink-muted">e mais {pluralize(hidden, 'novidade', 'novidades')}.</p>}
      </section>
    </Card>
  );
}
