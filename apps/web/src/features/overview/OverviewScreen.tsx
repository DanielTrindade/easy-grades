import { courseHours, type Semester, type ParseResponse } from '@easy-grades/core';
import { TriangleAlert } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { DetentSheet } from '@/components/DetentSheet';
import { semesterSummary } from '@/features/semester/projection-copy';
import type { Analysis } from '@/lib/use-analysis';
import { AaccCard } from './AaccCard';
import { CrTargetCard } from './CrTargetCard';
import { GradesCard } from './GradesCard';
import { PathChart } from './PathChart';
import { ReferenceGroup } from './ReferenceGroup';
import { RemainingList } from './RemainingList';
import { usePendingAacc } from './use-pending-aacc';
import { VerdictCard } from './VerdictCard';

// The band's sweep ends first; the path and grade bars rise for up to 850 ms, so the reveal is marked done after them.
const REVEAL_TAIL_MS = 500;

interface OverviewScreenProps {
  data: ParseResponse & { semester?: Semester | null };
  analysis: Analysis;
  reveal: boolean;
  onRevealed: () => void;
}

export function OverviewScreen({ data, analysis, reveal, onRevealed }: OverviewScreenProps) {
  const { curriculum, transcript } = data;
  const { progress, unknownStatuses } = analysis;
  const { aacc, pendingPercent, countedHours, officialAacc } = usePendingAacc(curriculum, transcript, progress);
  const registeredAacc = aacc.items.reduce((sum, activity) => sum + activity.hours, 0);
  const [aaccOpen, setAaccOpen] = useState(false);
  const aaccOpener = useRef<HTMLElement | null>(null);
  const summary = data.semester ? semesterSummary(data.semester.courses, (code) => courseHours(curriculum, code)) : null;
  // Activities the student registered are not on the transcript yet, but they are hours the verdict no longer asks for.
  const verdict = useMemo(
    () => ({ ...analysis.verdict, hoursAfter: { ...analysis.verdict.hoursAfter, aacc: Math.max(0, analysis.verdict.hoursAfter.aacc - countedHours) } }),
    [analysis.verdict, countedHours],
  );

  return (
    <div className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
      {unknownStatuses.length > 0 && (
        <p role="status" className="flex gap-2 rounded-card border border-danger/40 bg-danger/10 p-4 text-subhead lg:col-span-2">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
          <span>
            {unknownStatuses.length === 1 ? 'Uma disciplina tem' : `${unknownStatuses.length} disciplinas têm`} situação que
            não reconhecemos ({[...new Set(unknownStatuses.map((e) => e.rawStatus || 'vazia'))].join(', ')}) e ficaram fora
            das contas.
          </span>
        </p>
      )}

      <div className="grid min-w-0 gap-4 md:gap-6">
        <VerdictCard
          verdict={verdict}
          currentTerm={analysis.currentTerm}
          progress={progress}
          pendingPercent={pendingPercent}
          milestone={analysis.milestone}
          inProgress={analysis.inProgress}
          semesterSummary={summary}
          reveal={reveal}
          onRevealed={() => window.setTimeout(onRevealed, REVEAL_TAIL_MS)}
        />
        <PathChart
          terms={analysis.termHours}
          verdict={verdict}
          admissionTerm={transcript.admissionTerm}
          currentTerm={analysis.currentTerm}
          avgHoursPerTerm={analysis.pace.avgHoursPerTerm}
          reveal={reveal}
        />
        <RemainingList
          categories={progress.categories}
          verdict={verdict}
          registeredAaccHours={registeredAacc}
          onRegisterAacc={(opener) => {
            aaccOpener.current = opener;
            setAaccOpen(true);
          }}
        />
      </div>

      <div className="grid min-w-0 gap-4 md:gap-6">
        <CrTargetCard
          cr={analysis.cr}
          officialCr={transcript.officialCr}
          projection={analysis.projection}
          history={analysis.crHistory}
          transcript={transcript}
        />
        <GradesCard grades={analysis.grades} performance={analysis.performance} streak={analysis.streak} attempts={analysis.attempts} reveal={reveal} />
        <ReferenceGroup components={transcript.officialComponents} enade={transcript.enade} />
      </div>

      <DetentSheet
        open={aaccOpen}
        onOpenChange={setAaccOpen}
        title="Atividades complementares"
        detents={['large']}
        returnFocusRef={aaccOpener}
      >
        <AaccCard
          embedded
          officialHours={officialAacc.doneHours}
          requiredHours={officialAacc.requiredHours}
          countedHours={countedHours}
          activities={aacc.items}
          loading={aacc.loading}
          onAdd={aacc.add}
          onRemove={aacc.remove}
        />
      </DetentSheet>
    </div>
  );
}
