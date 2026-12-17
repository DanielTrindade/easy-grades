import type { ErrorCode, ProfileOption, SyncResult, SyncStage } from '@easy-grades/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, syncEcampus } from '@/lib/api';

export type SyncState =
  | { kind: 'idle' }
  | { kind: 'syncing'; stage: 'login' | SyncStage }
  | { kind: 'choose'; options: ProfileOption[] }
  | { kind: 'error'; code: ErrorCode; message: string }
  | { kind: 'done'; result: SyncResult; profileCourse: string | null };

interface Credentials {
  cpf: string;
  senha: string;
}

/**
 * Runs the sign-in. The password lives in a ref only while a sync or a profile choice needs it and is dropped as
 * soon as the sync ends, fails or is cancelled.
 */
export function useEcampusSync(savedProfile: string | null, onDone?: (result: SyncResult, profileCourse: string | null) => void) {
  const [state, setState] = useState<SyncState>({ kind: 'idle' });
  const credentials = useRef<Credentials | null>(null);
  const controller = useRef<AbortController | null>(null);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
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
      setState({ kind: 'done', result, profileCourse: perfilCurso });
      onDoneRef.current?.(result, perfilCurso);
    } catch (error) {
      if (abort.signal.aborted) return;
      if (error instanceof ApiError && error.code === 'PROFILE_CHOICE' && error.options) {
        setState({ kind: 'choose', options: error.options });
        return;
      }
      credentials.current = null;
      const apiError = error instanceof ApiError ? error : new ApiError('INTERNAL');
      setState({ kind: 'error', code: apiError.code, message: apiError.message });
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
