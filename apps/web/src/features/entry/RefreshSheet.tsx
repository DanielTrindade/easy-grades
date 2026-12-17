import { isPaired, type Curriculum, type SyncResult } from '@easy-grades/core';
import { useState, type RefObject } from 'react';
import { DetentSheet } from '@/components/DetentSheet';
import { formatUpdatedAt } from '@/lib/format';
import { useOnline } from '@/lib/use-online';
import { CurriculumFallback } from './CurriculumFallback';
import { EcampusLoginForm, type LoginInput } from './EcampusLoginForm';
import { ProfileChoice } from './ProfileChoice';
import { SyncProgress } from './SyncProgress';
import { syncError, useEcampusSync, type SyncOutcome } from './use-ecampus-sync';

interface RefreshSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lastUpdated: string;
  curriculum: Curriculum;
  profileCourse: string | null;
  onSynced: (outcome: SyncOutcome) => void;
  /** The e-Campus did not answer: the dashboard closes the sheet and keeps the saved data. */
  onUnavailable: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function RefreshSheet({
  open,
  onOpenChange,
  lastUpdated,
  curriculum,
  profileCourse,
  onSynced,
  onUnavailable,
  returnFocusRef,
}: RefreshSheetProps) {
  const online = useOnline();
  const [lastCpf, setLastCpf] = useState('');
  const { state, start, choose, cancel } = useEcampusSync(profileCourse, {
    onDone: (outcome) => {
      if (needsCurriculum(outcome.result, curriculum)) return;
      onSynced(outcome);
      cancel();
    },
    onError: (code) => {
      if (code !== 'ECAMPUS_UNAVAILABLE') return;
      onUnavailable();
      cancel();
    },
  });

  function handleOpenChange(next: boolean) {
    if (!next) cancel();
    onOpenChange(next);
  }

  function handleLogin({ cpf, senha }: LoginInput) {
    setLastCpf(cpf);
    start({ cpf, senha });
  }

  let panel;
  if (state.kind === 'syncing') {
    panel = <SyncProgress stage={state.stage} onCancel={cancel} />;
  } else if (state.kind === 'choose') {
    panel = <ProfileChoice options={state.options} onChoose={choose} onCancel={cancel} />;
  } else if (state.kind === 'done' && needsCurriculum(state.outcome.result, curriculum)) {
    const { result, profileCourse: chosen } = state.outcome;
    panel = (
      <CurriculumFallback
        transcript={result.transcript}
        onCancel={cancel}
        onPaired={(paired) => {
          onSynced({ result: { ...result, curriculum: paired, curriculumError: undefined }, profileCourse: chosen });
          cancel();
        }}
      />
    );
  } else {
    panel = (
      <EcampusLoginForm
        variant="refresh"
        busy={state.kind === 'done'}
        online={online}
        error={syncError(state)}
        defaultCpf={lastCpf}
        onSubmit={handleLogin}
      />
    );
  }

  return (
    <DetentSheet
      open={open}
      onOpenChange={handleOpenChange}
      title="Atualizar"
      description={`Última atualização: ${formatUpdatedAt(lastUpdated)}`}
      detents={['medium', 'large']}
      returnFocusRef={returnFocusRef}
    >
      {panel}
    </DetentSheet>
  );
}

// The e-Campus may stop publishing the matrix; the one already on the device still serves when the versions match.
function needsCurriculum(result: SyncResult, current: Curriculum): boolean {
  return result.curriculum === null && !isPaired(current, result.transcript);
}
