import { sampleCurriculum, sampleTranscript } from '@easy-grades/core/fixtures';
import type { SyncResult, SyncStage } from '@easy-grades/core';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  syncEcampus: vi.fn(),
  fetchCurriculum: vi.fn(),
  fetchCourses: vi.fn(),
  fetchCourseVersions: vi.fn(),
}));
vi.mock('@/lib/api', async (original) => ({ ...(await original<typeof import('@/lib/api')>()), ...api }));

import { ApiError } from '@/lib/api';
import { EntryScreen } from './EntryScreen';

const result: SyncResult = { curriculum: sampleCurriculum, transcript: sampleTranscript, semester: null, semesterError: 'ECAMPUS_CHANGED' };

beforeEach(() => {
  for (const mock of Object.values(api)) mock.mockReset();
  api.fetchCourses.mockResolvedValue([{ id: 2663, code: 'IE17', name: 'Engenharia de Software' }]);
  api.fetchCourseVersions.mockResolvedValue([{ id: 11572, version: '2025/2', situation: 'corrente' }]);
});

async function signIn(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('CPF'), '12345678909');
  await user.type(screen.getByLabelText('Senha do e-Campus'), 's3nha');
  await user.click(screen.getByRole('button', { name: 'Entrar com o e-Campus' }));
}

describe('EntryScreen', () => {
  it('opens on the e-Campus sign-in, under the same headline', () => {
    render(<EntryScreen onReady={vi.fn()} onPdf={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Veja onde você está no curso e o que cabe no próximo semestre.');
    expect(screen.getByText(/Entre com o seu login do e-Campus/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entrar com o e-Campus' })).toBeInTheDocument();
  });

  it('shows the real stages while syncing and hands over the result', async () => {
    let release!: (value: SyncResult) => void;
    api.syncEcampus.mockImplementation((_input, onStage: (stage: SyncStage) => void) => {
      onStage('historico');
      return new Promise((resolve) => (release = resolve));
    });
    const onReady = vi.fn();
    const user = userEvent.setup();
    render(<EntryScreen onReady={onReady} onPdf={vi.fn()} />);
    await signIn(user);
    expect(await screen.findByRole('heading', { name: 'Buscando seus dados no e-Campus' })).toBeInTheDocument();
    expect(screen.getByText('Entrar no e-Campus').closest('li')).toHaveAttribute('data-state', 'done');
    expect(screen.getByText('Baixar o histórico').closest('li')).toHaveAttribute('aria-current', 'step');
    release(result);
    await waitFor(() => expect(onReady).toHaveBeenCalledWith({ result, profileCourse: null }, false));
  });

  it('asks which programme to follow and continues with it', async () => {
    api.syncEcampus
      .mockRejectedValueOnce(
        new ApiError('PROFILE_CHOICE', 'Escolha.', [
          { courseCode: 'IE17', courseName: 'Engenharia de Software' },
          { courseCode: 'IE08', courseName: 'Ciência da Computação' },
        ]),
      )
      .mockResolvedValueOnce(result);
    const onReady = vi.fn();
    const user = userEvent.setup();
    render(<EntryScreen onReady={onReady} onPdf={vi.fn()} />);
    await signIn(user);
    await user.click(await screen.findByRole('radio', { name: /Ciência da Computação/ }));
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(onReady).toHaveBeenCalledWith({ result, profileCourse: 'IE08' }, false));
  });

  it('lets the student pick the course when the matrix is not published', async () => {
    api.syncEcampus.mockResolvedValue({ ...result, curriculum: null, curriculumError: 'CURRICULUM_NOT_FOUND' });
    api.fetchCurriculum.mockResolvedValue(sampleCurriculum);
    const onReady = vi.fn();
    const user = userEvent.setup();
    render(<EntryScreen onReady={onReady} onPdf={vi.fn()} />);
    await signIn(user);
    expect(await screen.findByRole('heading', { name: 'Escolha o seu curso' })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: /Escolher curso/ }));
    await user.click(screen.getByRole('option', { name: /Engenharia de Software/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continuar' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(onReady).toHaveBeenCalledWith({ result: { ...result, curriculum: sampleCurriculum, curriculumError: undefined }, profileCourse: null }, false));
  });

  it('keeps the PDF upload as the other way in', async () => {
    const user = userEvent.setup();
    render(<EntryScreen onReady={vi.fn()} onPdf={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Prefiro enviar o PDF do histórico' }));
    expect(await screen.findByText('Histórico escolar')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Entrar com o e-Campus' }));
    expect(screen.getByLabelText('CPF')).toBeInTheDocument();
  });
});
