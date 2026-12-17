import type { SyncResult } from '@easy-grades/core';
import type { RefObject } from 'react';
import { DetentSheet } from '@/components/DetentSheet';
import { formatUpdatedAt } from '@/lib/format';
import { useOnline } from '@/lib/use-online';
import { EcampusLoginForm } from './EcampusLoginForm';
import { ProfileChoice } from './ProfileChoice';
import { SyncProgress } from './SyncProgress';
import { useEcampusSync } from './use-ecampus-sync';

interface RefreshSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lastUpdated: string;
  profileCourse: string | null;
  onSynced: (result: SyncResult, profileCourse: string | null) => void;
  /** The e-Campus did not answer: the dashboard closes the sheet and keeps the saved data. */
  onUnavailable: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function RefreshSheet({ open, onOpenChange, lastUpdated, profileCourse, onSynced, onUnavailable, returnFocusRef }: RefreshSheetProps) {
  const online = useOnline();
  const { state, start, choose, cancel } = useEcampusSync(profileCourse, {
    onDone: onSynced,
    onError: (code) => {
      if (code === 'ECAMPUS_UNAVAILABLE') onUnavailable();
    },
  });

  function handleOpenChange(next: boolean) {
    if (!next) cancel();
    onOpenChange(next);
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
      {state.kind === 'syncing' && <SyncProgress stage={state.stage} onCancel={cancel} />}
      {state.kind === 'choose' && <ProfileChoice options={state.options} onChoose={choose} onCancel={cancel} />}
      {(state.kind === 'idle' || state.kind === 'error' || state.kind === 'done') && (
        <EcampusLoginForm
          variant="refresh"
          busy={state.kind === 'done'}
          online={online}
          error={state.kind === 'error' ? { code: state.code, message: state.message } : null}
          onSubmit={({ cpf, senha }) => start({ cpf, senha })}
        />
      )}
    </DetentSheet>
  );
}
