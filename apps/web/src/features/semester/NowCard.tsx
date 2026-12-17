import type { NowItem } from '@easy-grades/core';
import { CircleCheck, CircleX, Sparkles, TriangleAlert } from 'lucide-react';
import { useId } from 'react';
import { Card } from '@/components/Card';
import { CardCaption } from '@/components/CardCaption';
import { cn } from '@/lib/utils';

const ITEM_STYLE: Record<NowItem['tone'], { icon: typeof Sparkles; color: string }> = {
  danger: { icon: CircleX, color: 'text-danger' },
  warning: { icon: TriangleAlert, color: 'text-warning' },
  news: { icon: Sparkles, color: 'text-pen-ink' },
};

function NowText({ item }: { item: NowItem }) {
  const lead = `${item.courseName}:`;
  if (!item.text.startsWith(lead)) return <span>{item.text}</span>;
  return (
    <span className="min-w-0">
      <span className="font-semibold">{lead}</span>
      {item.text.slice(lead.length)}
    </span>
  );
}

export function NowCard({ items }: { items: readonly NowItem[] }) {
  const headingId = useId();
  return (
    <Card className="p-5">
      <section aria-labelledby={headingId}>
        <CardCaption id={headingId} icon={Sparkles}>
          Agora
        </CardCaption>
        {items.length === 0 ? (
          <p className="mt-2 flex items-center gap-2 text-subhead">
            <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
            Nada pede atenção agora.
          </p>
        ) : (
          <ul className="mt-2 grid gap-2.5">
            {items.map((item) => {
              const { icon: Icon, color } = ITEM_STYLE[item.tone];
              return (
                <li key={`${item.tone}-${item.courseCode}`} className="flex gap-2.5 text-subhead">
                  <Icon aria-hidden className={cn('mt-0.5 size-4 shrink-0', color)} />
                  <NowText item={item} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Card>
  );
}
