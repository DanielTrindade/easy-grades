import { sampleCurriculum, sampleTranscript } from '@easy-grades/core/fixtures';
import type { SyncResult } from '@easy-grades/core';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ syncEcampus: vi.fn() }));
vi.mock('@/lib/api', async (original) => ({ ...(await original<typeof import('@/lib/api')>()), ...api }));

import { ApiError } from '@/lib/api';
import { RefreshSheet } from './RefreshSheet';

const result: SyncResult = { curriculum: sampleCurriculum, transcript: sampleTranscript, semester: null, semesterError: 'ECAMPUS_CHANGED' };
const lastUpdated = new Date(2025, 11, 14, 9, 10).toISOString();

beforeEach(() => {
  api.syncEcampus.mockReset();
});

function setup(onSynced = vi.fn(), onUnavailable = vi.fn()) {
  render(
    <RefreshSheet open onOpenChange={vi.fn()} lastUpdated={lastUpdated} curriculum={sampleCurriculum} profileCourse="IE17" onSynced={onSynced} onUnavailable={onUnavailable} />,
  );
  return { onSynced, onUnavailable, user: userEvent.setup() };
}

async function submit(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('CPF'), '12345678909');
  await user.type(screen.getByLabelText('Senha do e-Campus'), 's3nha');
  await user.click(screen.getByRole('button', { name: 'Atualizar agora' }));
}

describe('RefreshSheet', () => {
  it('says when the data was last updated and offers no no-save choice', () => {
    setup();
    expect(screen.getByRole('dialog', { name: 'Atualizar' })).toBeInTheDocument();
    expect(screen.getByText(/Última atualização: 14\/12, 09:10/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('refreshes with the saved programme and hands over the result', async () => {
    api.syncEcampus.mockResolvedValue(result);
    const { onSynced, user } = setup();
    await submit(user);
    await waitFor(() => expect(onSynced).toHaveBeenCalledWith({ result, profileCourse: 'IE17' }));
    expect(api.syncEcampus.mock.calls[0]![0]).toEqual({ cpf: '123.456.789-09', senha: 's3nha', perfilCurso: 'IE17' });
  });

  it('keeps the CPF after a wrong password', async () => {
    api.syncEcampus.mockRejectedValue(new ApiError('ECAMPUS_AUTH'));
    const { user } = setup();
    await submit(user);
    expect(await screen.findByText('CPF ou senha incorretos.')).toBeInTheDocument();
    expect(screen.getByLabelText('CPF')).toHaveValue('123.456.789-09');
    expect(screen.getByLabelText('Senha do e-Campus')).toHaveValue('');
  });

  it('asks for the course when the matrix is gone and the saved one belongs to another version', async () => {
    const other = { ...sampleTranscript, curriculumVersion: '1999/1' };
    api.syncEcampus.mockResolvedValue({ ...result, curriculum: null, curriculumError: 'CURRICULUM_NOT_FOUND', transcript: other });
    const { onSynced, user } = setup();
    await submit(user);
    expect(await screen.findByText('Escolha o seu curso')).toBeInTheDocument();
    expect(onSynced).not.toHaveBeenCalled();
  });

  it('keeps the saved matrix when it still pairs with the transcript', async () => {
    api.syncEcampus.mockResolvedValue({ ...result, curriculum: null, curriculumError: 'CURRICULUM_NOT_FOUND' });
    const { onSynced, user } = setup();
    await submit(user);
    await waitFor(() => expect(onSynced).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Atualizar agora' })).toBeEnabled();
  });

  it('hands an unreachable e-Campus back to the dashboard', async () => {
    api.syncEcampus.mockRejectedValue(new ApiError('ECAMPUS_UNAVAILABLE'));
    const { onUnavailable, user } = setup();
    await submit(user);
    await waitFor(() => expect(onUnavailable).toHaveBeenCalled());
  });
});
