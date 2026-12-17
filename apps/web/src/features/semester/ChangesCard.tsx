import { changeText, type Change } from '@easy-grades/core';
import { Sparkles } from 'lucide-react';
import { useId } from 'react';
import { Card } from '@/components/Card';
import { formatShortDate, pluralize } from '@/lib/format';

const VISIBLE = 5;

interface ChangesCardProps {
  since: string;
  changes: readonly Change[];
}

export function ChangesCard({ since, changes }: ChangesCardProps) {
  const headingId = useId();
  const hidden = changes.length - VISIBLE;
  return (
    <Card className="p-5">
      <section aria-labelledby={headingId}>
        <h2 id={headingId} className="flex items-center gap-1.5 font-sans text-caption font-semibold tracking-normal font-stretch-normal text-pen-ink">
          <Sparkles aria-hidden className="size-4 shrink-0" />
          Novidades desde {formatShortDate(since)}
        </h2>
        <ul className="mt-2 grid">
          {changes.slice(0, VISIBLE).map((change, index) => (
            <li key={`${change.courseCode}-${change.kind}-${index}`} className="border-hairline py-2 text-subhead not-first:border-t">
              {changeText(change)}
            </li>
          ))}
        </ul>
        {hidden > 0 && <p className="mt-1 text-footnote text-ink-muted">e mais {pluralize(hidden, 'novidade', 'novidades')}.</p>}
      </section>
    </Card>
  );
}
