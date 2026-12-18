import { formatTerm, type CourseAttempts, type GradeBandKey, type GradeInsights, type PerformanceInsights, type StreakInsights } from '@easy-grades/core';
import { CircleCheck, RotateCcw } from 'lucide-react';
import { useId, type CSSProperties } from 'react';
import { Card } from '@/components/Card';
import { formatGrade, pluralize, toTitleCase } from '@/lib/format';
import { listNames } from '@/features/semester/projection-copy';

const BAND_LABELS: Record<GradeBandKey, string> = { abaixo6: '< 6', '6a7': '6–7', '7a8': '7–8', '8a9': '8–9', '9a10': '9+' };
const BAND_NAMES: Record<GradeBandKey, string> = {
  abaixo6: 'abaixo de 6',
  '6a7': 'de 6 a 7',
  '7a8': 'de 7 a 8',
  '8a9': 'de 8 a 9',
  '9a10': '9 ou mais',
};

interface GradesCardProps {
  grades: GradeInsights | null;
  performance: PerformanceInsights;
  streak: StreakInsights;
  attempts: CourseAttempts[];
  reveal: boolean;
}

export function failureLine(performance: PerformanceInsights, streak: StreakInsights): string {
  if (performance.failures === 0) return 'Nenhuma reprovação até aqui.';
  const last = streak.lastFailureTerm ? `, a última em ${formatTerm(streak.lastFailureTerm)}` : '';
  const since = streak.terms > 0 ? ` Desde então, ${pluralize(streak.terms, 'período', 'períodos')} sem reprovar.` : '';
  const open = performance.unresolvedFailures;
  const redo =
    open.length === 0
      ? ''
      : ` Ainda por refazer: ${listNames(open.map((failure) => toTitleCase(failure.name)))}${
          performance.retakingNow.length > 0 ? `, ${performance.retakingNow.length === open.length ? 'já em curso' : `${performance.retakingNow.length} já em curso`}` : ''
        }.`;
  return `${pluralize(performance.failures, 'reprovação', 'reprovações')}${last}.${since}${redo}`;
}

export function GradesCard({ grades, performance, streak, attempts, reveal }: GradesCardProps) {
  const headingId = useId();
  if (grades === null || grades.count === 0) return null;
  const top = Math.max(...grades.bands.map((band) => band.count), 1);
  const peak = grades.bands.reduce((best, band) => (band.count > best.count ? band : best));
  const label = `Notas por faixa: ${grades.bands.map((band) => `${BAND_NAMES[band.key]}, ${band.count}`).join('; ')}`;
  const retakes = attempts.filter((item) => item.approved).slice(0, 3);

  return (
    <Card className="p-5 md:p-6">
      <section aria-labelledby={headingId}>
        <h2 id={headingId} className="text-title3">
          Notas
        </h2>
        <p className="mt-1 text-subhead text-ink-muted text-pretty">
          Metade das suas {grades.count} notas é {formatGrade(grades.median)} ou mais
          {grades.ninePlus > 0 ? `; ${pluralize(grades.ninePlus, 'chega', 'chegam')} a 9 ou mais` : ''}.
        </p>
        <div role="img" aria-label={label} data-reveal={reveal || undefined} className="mt-4 grid h-24 grid-cols-5 items-end gap-1.5">
          {grades.bands.map((band, index) => (
            <div key={band.key} className="flex h-full flex-col justify-end">
              <span className="mb-0.5 text-center text-caption text-ink-muted tabular-nums">{band.count}</span>
              <span
                aria-hidden
                className={band.key === peak.key ? 'path-bar block rounded-t-[5px] rounded-b-[2px] bg-pen' : 'path-bar block rounded-t-[5px] rounded-b-[2px] bg-pen/60'}
                style={{ height: `${Math.max(4, (band.count / top) * 100)}%`, '--i': index } as CSSProperties}
              />
            </div>
          ))}
        </div>
        <div aria-hidden className="mt-1.5 grid grid-cols-5 gap-1.5 text-center text-caption text-ink-muted">
          {grades.bands.map((band) => (
            <span key={band.key}>{BAND_LABELS[band.key]}</span>
          ))}
        </div>
        <p className="mt-4 flex gap-2.5 border-t border-hairline pt-3.5 text-subhead text-pretty">
          {performance.failures === 0 ? (
            <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
          ) : (
            <RotateCcw aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-muted" />
          )}
          <span>{failureLine(performance, streak)}</span>
        </p>
        {retakes.length > 0 && (
          <p className="mt-1.5 pl-6.5 text-footnote text-ink-muted text-pretty">
            Aprovadas depois de mais de uma tentativa:{' '}
            {listNames(retakes.map((item) => `${toTitleCase(item.name)} (${item.attempts}ª)`))}.
          </p>
        )}
      </section>
    </Card>
  );
}
