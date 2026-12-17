import type { ErrorCode, ProfileOption, SyncResult, SyncStage } from '@easy-grades/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, syncEcampus } from '@/lib/api';

/** "login" happens before the server streams its first stage, so only the client knows it. */
export type ProgressStage = 'login' | SyncStage;

/** What one sync brought, with the programme it was read for (sent again on every refresh). */
export interface SyncOutcome {
  result: SyncResult;
  profileCourse: string | null;
}

export type SyncState =
  | { kind: 'idle' }
  | { kind: 'syncing'; stage: ProgressStage }
  | { kind: 'choose'; options: ProfileOption[] }
  | { kind: 'error'; code: ErrorCode; message: string }
  | { kind: 'done'; outcome: SyncOutcome };

interface Credentials {
  cpf: string;
  senha: string;
}

export interface SyncCallbacks {
  onDone?: (outcome: SyncOutcome) => void;
  onError?: (code: ErrorCode) => void;
}

export const syncError = (state: SyncState): { code: ErrorCode; message: string } | null =>
  state.kind === 'error' ? { code: state.code, message: state.message } : null;

// The password lives in a ref only while a sync or a profile choice needs it, and is dropped as soon as the sync
// ends, fails or is cancelled.
export function useEcampusSync(savedProfile: string | null, callbacks: SyncCallbacks = {}) {
  const [state, setState] = useState<SyncState>({ kind: 'idle' });
  const credentials = useRef<Credentials | null>(null);
  const controller = useRef<AbortController | null>(null);
  const callbacksRef = useRef(callbacks);
  useEffect(() => {
    callbacksRef.current = callbacks;
  });

  const run = useCallback(async (perfilCurso: string | null) => {
    const current = credentials.current;
    if (!current) return;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setState({ kind: 'syncing', stage: 'login' });
    try {
      const result = await syncEcampus(
        { ...current, ...(perfilCurso ? { perfilCurso } : {}) },
        (stage) => setState({ kind: 'syncing', stage }),
        abort.signal,
      );
      credentials.current = null;
      const outcome = { result, profileCourse: perfilCurso };
      setState({ kind: 'done', outcome });
      callbacksRef.current.onDone?.(outcome);
    } catch (error) {
      if (abort.signal.aborted) return;
      if (error instanceof ApiError && error.code === 'PROFILE_CHOICE' && error.options) {
        setState({ kind: 'choose', options: error.options });
        return;
      }
      credentials.current = null;
      const apiError = error instanceof ApiError ? error : new ApiError('INTERNAL');
      setState({ kind: 'error', code: apiError.code, message: apiError.message });
      callbacksRef.current.onError?.(apiError.code);
    }
  }, []);

  const start = useCallback(
    (input: Credentials) => {
      credentials.current = input;
      void run(savedProfile);
    },
    [run, savedProfile],
  );

  const choose = useCallback((courseCode: string) => void run(courseCode), [run]);

  const cancel = useCallback(() => {
    controller.current?.abort();
    credentials.current = null;
    setState({ kind: 'idle' });
  }, []);

  useEffect(() => () => controller.current?.abort(), []);

  return { state, start, choose, cancel };
}
