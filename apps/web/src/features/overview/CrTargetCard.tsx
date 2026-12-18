import { crTarget, formatTerm, type CrProjectionInsights, type TermCr, type Transcript } from '@easy-grades/core';
import { TriangleAlert } from 'lucide-react';
import { useId, useState } from 'react';
import { Card } from '@/components/Card';
import { crTargets } from './overview-copy';
import { SegmentedControl } from '@/components/SegmentedControl';
import { formatCr, formatOneDecimal, formatShortTerm, pluralize } from '@/lib/format';

interface CrTargetCardProps {
  cr: number | null;
  officialCr: number | null;
  projection: CrProjectionInsights;
  history: TermCr[];
  transcript: Transcript;
}

type Target = `${number}`;

function answer(transcript: Transcript, projection: CrProjectionInsights, target: number): { text: string; out: boolean } {
  const goal = formatOneDecimal(target);
  const result = crTarget(transcript, projection.remainingHours, target);
  if (!result.reachable || result.needed === null) {
    return { text: `${goal} não dá mais: ${formatCr(projection.best)} é o máximo, com 10 em todas as que faltam.`, out: true };
  }
  if (result.needed <= 5) return { text: `Basta aprovar: com 5 em todas, você se forma com ${formatCr(projection.worst)}, acima de ${goal}.`, out: false };
  return { text: `Para se formar com ${goal}, sua média nas que faltam precisa ser ${formatOneDecimal(result.needed)}.`, out: false };
}

export function CrTargetCard({ cr, officialCr, projection, history, transcript }: CrTargetCardProps) {
  const headingId = useId();
  const shown = officialCr ?? cr;
  const targets = shown === null ? [] : crTargets(shown);
  const [target, setTarget] = useState<Target>(() => String(targets[1] ?? targets[0] ?? 8) as Target);
  const canProject = projection.remainingHours > 0 && shown !== null;
  const reply = canProject ? answer(transcript, projection, Number(target)) : null;

  return (
    <Card className="p-5 md:p-6">
      <section aria-labelledby={headingId}>
        <h2 id={headingId} className="text-title3">
          Coeficiente de rendimento
        </h2>
        <div className="mt-2 flex items-end justify-between gap-3">
          <span className="heading-ink text-[2.5rem] leading-none tabular-nums">{formatCr(shown)}</span>
          <span className="text-right text-footnote text-ink-muted">
            {officialCr !== null ? 'valor do e-Campus' : 'calculado pelo app'}
            {canProject && (
              <>
                <br />
                {pluralize(projection.remainingCourses, 'obrigatória por cursar', 'obrigatórias por cursar')}
              </>
            )}
          </span>
        </div>
        {canProject && reply && (
          <>
            <SegmentedControl
              label="Meta de CR para a formatura"
              className="mt-4 flex w-full"
              items={targets.map((value) => ({ value: String(value) as Target, content: formatOneDecimal(value) }))}
              value={target}
              onValueChange={setTarget}
            />
            <p aria-live="polite" className="mt-3 text-body text-pretty">
              <span key={target} className={reply.out ? 'answer-swap flex gap-2 text-warning' : 'answer-swap block'}>
                {reply.out && <TriangleAlert aria-hidden className="mt-1 size-4 shrink-0" />}
                <span>{reply.text}</span>
              </span>
            </p>
            {officialCr !== null && cr !== null && officialCr !== cr && (
              <p className="mt-1.5 text-footnote text-ink-muted text-pretty">
                Pelas notas do histórico, o CR é {formatCr(cr)}; as metas partem dele.
              </p>
            )}
            <p className="mt-1.5 text-footnote text-ink-muted text-pretty">
              Contando só as obrigatórias que faltam: com 5 em todas, o CR final fica em {formatCr(projection.worst)}; com 10, em{' '}
              {formatCr(projection.best)}.
            </p>
          </>
        )}
        {history.length >= 2 && <CrLine history={history} />}
      </section>
    </Card>
  );
}

function CrLine({ history: all }: { history: TermCr[] }) {
  const history = all.filter((row): row is TermCr & { cumulativeCr: number } => row.cumulativeCr !== null);
  if (history.length < 2) return null;
  const values = history.map((row) => row.cumulativeCr);
  const min = Math.min(...values) - 0.15;
  const max = Math.max(...values) + 0.15;
  const width = 320;
  const x = (i: number) => 18 + (i * (width - 36)) / Math.max(1, history.length - 1);
  const y = (v: number) => 12 + (1 - (v - min) / (max - min)) * 58;
  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const last = values.length - 1;
  const label = `CR acumulado por período: ${history.map((row) => `${formatTerm(row.term)}, ${formatCr(row.cumulativeCr)}`).join('; ')}`;
  return (
    <svg viewBox={`0 0 ${width} 96`} className="mt-5 w-full overflow-visible" role="img" aria-label={label}>
      <line x1="6" x2={width - 6} y1="78" y2="78" className="stroke-hairline" strokeWidth="1" />
      <polyline points={points} fill="none" className="stroke-pen" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {values.map((v, i) => (
        <circle key={history[i]!.term} cx={x(i)} cy={y(v)} r={i === last ? 4.5 : 3.5} strokeWidth="2" className={i === last ? 'fill-pen stroke-pen' : 'fill-surface stroke-pen'} />
      ))}
      <text x={x(last)} y={y(values[last]!) - 10} textAnchor="end" className="fill-ink text-[11px] font-semibold">
        {formatCr(values[last]!)}
      </text>
      {history.map((row, i) => (
        <text key={row.term} x={x(i)} y="93" textAnchor={i === 0 ? 'start' : i === last ? 'end' : 'middle'} className="fill-ink-muted text-[11px]">
          {formatShortTerm(row.term)}
        </text>
      ))}
    </svg>
  );
}
