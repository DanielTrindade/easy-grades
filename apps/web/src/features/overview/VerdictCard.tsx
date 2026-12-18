import type { GraduationVerdict, InProgressInsights, MilestoneInsights, Progress } from '@easy-grades/core';
import { ChevronRight, CircleCheck, CircleDot, Clock, CircleX, TriangleAlert } from 'lucide-react';
import { useId } from 'react';
import { Card } from '@/components/Card';
import { Button } from '@/components/ui/button';
import type { SummaryTone } from '@/features/semester/projection-copy';
import { cn } from '@/lib/utils';
import { paceLine, verdictNeed, verdictTitle } from './overview-copy';
import { ProgressBand } from './ProgressBand';

const SUMMARY_ICON: Record<SummaryTone, typeof CircleCheck> = {
  ok: CircleCheck,
  pen: CircleDot,
  warning: TriangleAlert,
  danger: CircleX,
};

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
  semesterSummary: { text: string; tone: SummaryTone } | null;
  reveal: boolean;
  onRevealed: () => void;
}

export function VerdictCard({ verdict, currentTerm, semesterSummary, ...band }: VerdictCardProps) {
  const headingId = useId();
  const SummaryIcon = semesterSummary ? SUMMARY_ICON[semesterSummary.tone] : CircleCheck;
  const need = verdictNeed(verdict);
  const pace = paceLine(verdict);
  const PaceIcon = pace ? PACE_STYLE[pace.tone].icon : Clock;

  return (
    <Card className="p-5 md:p-6">
      <section aria-labelledby={headingId}>
        <h2 id={headingId} className="heading-ink text-title1 text-balance">
          {verdictTitle(verdict, currentTerm)}
        </h2>
        {need && <p className="mt-2 text-callout text-pretty">{need}</p>}
        {pace && (
          <p className={cn('mt-2.5 flex gap-2 text-callout text-pretty', pace.tone === 'ok' ? 'text-ink-muted' : 'text-ink')}>
            <PaceIcon aria-hidden className={cn('mt-0.5 size-4 shrink-0', PACE_STYLE[pace.tone].color)} />
            <span>{pace.text}</span>
          </p>
        )}
        <ProgressBand currentTerm={currentTerm} {...band} />
        {semesterSummary && (
          <Button
            asChild
            variant="ghost"
            className="mt-4 h-auto min-h-11 w-full justify-start rounded-group bg-pen-tint px-3.5 py-2 text-left text-subhead font-semibold whitespace-normal text-pen-ink hover:bg-pen-tint hover:text-pen-ink"
          >
            <a href="#/semestre">
              <SummaryIcon
                aria-hidden
                className={cn('size-4 shrink-0', semesterSummary.tone === 'danger' && 'text-danger', semesterSummary.tone === 'warning' && 'text-warning')}
              />
              <span className="flex-1">{semesterSummary.text}</span>
              <ChevronRight aria-hidden className="size-4 shrink-0" />
            </a>
          </Button>
        )}
      </section>
    </Card>
  );
}
