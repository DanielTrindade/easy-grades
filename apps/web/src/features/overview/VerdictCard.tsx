import type { GraduationVerdict, InProgressInsights, MilestoneInsights, Progress } from '@easy-grades/core';
import { CircleCheck, Clock, CircleX, TriangleAlert } from 'lucide-react';
import { Card } from '@/components/Card';
import { cn } from '@/lib/utils';
import { paceLine, verdictNeed, verdictTitle } from './overview-copy';
import { ProgressBand } from './ProgressBand';

const PACE_STYLE = {
  ok: { icon: Clock, color: 'text-ink-muted' },
  warning: { icon: TriangleAlert, color: 'text-warning' },
  danger: { icon: CircleX, color: 'text-danger' },
} as const;

interface VerdictCardProps {
  verdict: GraduationVerdict;
  currentTerm: string | null;
  progress: Progress;
  pendingPercent: number;
  milestone: MilestoneInsights | null;
  inProgress: InProgressInsights | null;
  /** One line about the current term from the e-Campus grades, linking to the Semestre. */
  semesterSummary: string | null;
  reveal: boolean;
  onRevealed: () => void;
}

export function VerdictCard({ verdict, currentTerm, semesterSummary, ...band }: VerdictCardProps) {
  const need = verdictNeed(verdict);
  const pace = paceLine(verdict);
  const PaceIcon = pace ? PACE_STYLE[pace.tone].icon : Clock;

  return (
    <Card className="p-5 md:p-6">
      <section aria-labelledby="veredito">
        <h2 id="veredito" className="heading-ink text-title1 text-balance">
          {verdictTitle(verdict, currentTerm)}
        </h2>
        {need && <p className="mt-2 text-callout text-pretty">{need}</p>}
        {pace && (
          <p className={cn('mt-2.5 flex gap-2 text-callout text-pretty', pace.tone === 'ok' ? 'text-ink-muted' : 'text-ink')}>
            <PaceIcon aria-hidden className={cn('mt-0.5 size-4 shrink-0', PACE_STYLE[pace.tone].color)} />
            <span>{pace.text}</span>
          </p>
        )}
        <ProgressBand {...band} />
        {semesterSummary && (
          <a
            href="#/semestre"
            className="mt-4 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-pen-tint px-3 text-footnote font-semibold text-pen-ink outline-none transition-transform duration-150 ease-snap focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97] motion-reduce:transition-none"
          >
            <CircleCheck aria-hidden className="size-4 shrink-0" />
            {semesterSummary}
          </a>
        )}
      </section>
    </Card>
  );
}
