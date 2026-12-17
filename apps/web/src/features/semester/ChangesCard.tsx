import { changeText, type Change } from '@easy-grades/core';
import { Sparkles } from 'lucide-react';
import { useId } from 'react';
import { Card } from '@/components/Card';
import { CardCaption } from '@/components/CardCaption';
import { formatShortDate, pluralize } from '@/lib/format';
import { cn } from '@/lib/utils';
import { withTitledChanges } from './titled-names';

const VISIBLE = 5;

interface ChangesCardProps {
  since: string;
  changes: readonly Change[];
  className?: string;
}

export function ChangesCard({ since, changes, className }: ChangesCardProps) {
  const headingId = useId();
  const texts = [...new Set(withTitledChanges(changes).map(changeText))];
  const hidden = texts.length - VISIBLE;
  return (
    <Card className={cn('p-5', className)}>
      <section aria-labelledby={headingId}>
        <CardCaption id={headingId} icon={Sparkles}>
          {`Novidades desde ${formatShortDate(since)}`}
        </CardCaption>
        <ul className="mt-2 grid">
          {texts.slice(0, VISIBLE).map((text) => (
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
