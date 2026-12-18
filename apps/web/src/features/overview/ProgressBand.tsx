import { formatTerm, type InProgressInsights, type MilestoneInsights, type Progress } from '@easy-grades/core';
import { formatHours, formatPercent } from '@/lib/format';

interface ProgressBandProps {
  progress: Progress;
  currentTerm: string | null;
  /** Percentage points from activities the student registered and the coordination has not posted yet. */
  pendingPercent: number;
  milestone: MilestoneInsights | null;
  inProgress: InProgressInsights | null;
  reveal: boolean;
  onRevealed: () => void;
}

function bandParts(progress: Progress, pendingPercent: number, inProgress: InProgressInsights | null) {
  const percent = progress.officialPercent ?? progress.percent;
  const room = Math.max(0, 100 - percent);
  const registered = Math.min(pendingPercent, room);
  const ifApproved = inProgress?.percentIfApproved ?? null;
  const enrolled = ifApproved !== null ? Math.min(ifApproved - percent, room - registered) : 0;
  const parts = [`${formatPercent(percent)} do curso concluído`];
  if (registered > 0) parts.push(`mais ${formatPercent(registered)} em atividades registradas por você`);
  if (ifApproved !== null) parts.push(`aprovando o semestre, ${formatPercent(ifApproved)}`);
  return { percent, registered, enrolled, label: parts.join('; ') };
}

function milestoneText(milestone: MilestoneInsights, currentTerm: string | null): string {
  if (milestone.term !== null && milestone.term === currentTerm) return `Meta de ${milestone.target}%: ao fim deste semestre, se aprovar tudo.`;
  const when = milestone.term ? `; no seu ritmo, em ${formatTerm(milestone.term)}` : '';
  return `Meta de ${milestone.target}%: faltam ${formatHours(milestone.hoursLeft)}${when}.`;
}

export function ProgressBand({ progress, currentTerm, pendingPercent, milestone, inProgress, reveal, onRevealed }: ProgressBandProps) {
  const { percent, registered, enrolled, label } = bandParts(progress, pendingPercent, inProgress);

  return (
    <div className="mt-5">
      <div
        role="img"
        aria-label={label}
        className="marker-band relative h-4 overflow-hidden"
        data-reveal={reveal || undefined}
        onAnimationEnd={reveal ? onRevealed : undefined}
      >
        <div className="marker-fills absolute inset-0">
          <span aria-hidden data-segment="done" className="absolute inset-y-0 left-0 bg-pen" style={{ width: `${percent}%` }} />
          {registered > 0 && (
            <span aria-hidden data-segment="registered" className="band-hatch absolute inset-y-0" style={{ left: `${percent}%`, width: `${registered}%` }} />
          )}
          {enrolled > 0 && (
            <span
              aria-hidden
              data-segment="enrolled"
              className="band-hatch absolute inset-y-0 opacity-60"
              style={{ left: `${percent + registered}%`, width: `${enrolled}%` }}
            />
          )}
          {milestone && milestone.target < 100 && (
            <span aria-hidden data-milestone={milestone.target} className="absolute inset-y-0 border-l-2 border-dashed border-ink-muted" style={{ left: `${milestone.target}%` }} />
          )}
        </div>
      </div>
      <p className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-footnote text-ink-muted">
        <span>
          <span className="heading-ink text-headline text-ink tabular-nums">{formatPercent(percent)}</span> concluído ·{' '}
          {formatHours(progress.doneHours)} de {formatHours(progress.requiredHours)}
        </span>
        {inProgress?.percentIfApproved != null && <span>aprovando o semestre: {formatPercent(inProgress.percentIfApproved)}</span>}
      </p>
      {milestone && milestone.target < 100 && <p className="mt-1 text-footnote text-ink-muted">{milestoneText(milestone, currentTerm)}</p>}
      {registered > 0 && (
        <p className="mt-1 text-footnote text-ink-muted">
          Com as atividades que você registrou: {formatPercent(Math.min(100, percent + registered))}.
        </p>
      )}
      {progress.divergent && progress.officialPercent !== null && (
        <p className="mt-1 text-footnote text-ink-muted text-pretty">
          O e-Campus informa {formatPercent(progress.officialPercent)}; pelas disciplinas do histórico calculamos{' '}
          {formatPercent(progress.percent)}. Mostramos o valor do e-Campus.
        </p>
      )}
    </div>
  );
}
