import { sampleCurriculum, sampleTranscript } from '@easy-grades/core/fixtures';
import type { SyncResult, SyncStage } from '@easy-grades/core';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ syncEcampus: vi.fn() }));
vi.mock('@/lib/api', async (original) => ({ ...(await original<typeof import('@/lib/api')>()), syncEcampus: api.syncEcampus }));

import { ApiError } from '@/lib/api';
import { useEcampusSync } from './use-ecampus-sync';

const result: SyncResult = { curriculum: sampleCurriculum, transcript: sampleTranscript, semester: null, semesterError: 'ECAMPUS_CHANGED' };
const input = { cpf: '123.456.789-09', senha: 's3nha' };

beforeEach(() => {
  api.syncEcampus.mockReset();
});

describe('useEcampusSync', () => {
  it('walks through the stages and ends with the result', async () => {
    api.syncEcampus.mockImplementation(async (_input, onStage: (stage: SyncStage) => void) => {
      onStage('historico');
      return result;
    });
    const { result: hook } = renderHook(() => useEcampusSync(null));
    act(() => hook.current.start(input));
    await waitFor(() => expect(hook.current.state).toEqual({ kind: 'done', outcome: { result, profileCourse: null } }));
  });

  it('asks for a programme and retries with the same credentials', async () => {
    api.syncEcampus
      .mockRejectedValueOnce(new ApiError('PROFILE_CHOICE', 'Escolha.', [{ courseCode: 'IE17', courseName: 'Engenharia de Software' }]))
      .mockResolvedValueOnce(result);
    const { result: hook } = renderHook(() => useEcampusSync(null));
    act(() => hook.current.start(input));
    await waitFor(() => expect(hook.current.state.kind).toBe('choose'));
    act(() => hook.current.choose('IE17'));
    await waitFor(() => expect(hook.current.state).toEqual({ kind: 'done', outcome: { result, profileCourse: 'IE17' } }));
    expect(api.syncEcampus.mock.calls[1]![0]).toEqual({ ...input, perfilCurso: 'IE17' });
  });

  it('sends the saved programme on a refresh', async () => {
    api.syncEcampus.mockResolvedValue(result);
    const { result: hook } = renderHook(() => useEcampusSync('IE17'));
    act(() => hook.current.start(input));
    await waitFor(() => expect(hook.current.state.kind).toBe('done'));
    expect(api.syncEcampus.mock.calls[0]![0]).toEqual({ ...input, perfilCurso: 'IE17' });
  });

  it('reports errors with their fixed message', async () => {
    api.syncEcampus.mockRejectedValue(new ApiError('ECAMPUS_AUTH', 'CPF ou senha incorretos.'));
    const { result: hook } = renderHook(() => useEcampusSync(null));
    act(() => hook.current.start(input));
    await waitFor(() => expect(hook.current.state).toEqual({ kind: 'error', code: 'ECAMPUS_AUTH', message: 'CPF ou senha incorretos.' }));
  });

  it('cancels by aborting the request and going back to the form', async () => {
    let aborted = false;
    api.syncEcampus.mockImplementation(
      (_input, _onStage, signal: AbortSignal) =>
        new Promise((_, reject) =>
          signal.addEventListener('abort', () => {
            aborted = true;
            reject(new DOMException('aborted', 'AbortError'));
          }),
        ),
    );
    const { result: hook } = renderHook(() => useEcampusSync(null));
    act(() => hook.current.start(input));
    expect(hook.current.state).toEqual({ kind: 'syncing', stage: 'login' });
    act(() => hook.current.cancel());
    await waitFor(() => expect(hook.current.state).toEqual({ kind: 'idle' }));
    expect(aborted).toBe(true);
  });
});
