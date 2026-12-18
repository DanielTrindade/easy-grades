import { sampleCurriculum, sampleTranscript } from '@easy-grades/core/fixtures';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { clearAaccActivities, loadAaccActivities, saveAaccActivities } from './lib/aacc-storage';
import { clearDataset, loadDataset, saveDataset, STORAGE_VERSION, writeRawForTests } from './lib/storage';

// Lets a test make the flowchart throw on render, to exercise its error boundary.
const flowchart = vi.hoisted(() => ({ broken: false }));
vi.mock('@/features/flowchart/FlowchartScreen', () => ({
  default: () => {
    if (flowchart.broken) throw new Error('flowchart boom');
    return <p>Fluxograma de teste</p>;
  },
}));

describe('App', () => {
  beforeEach(async () => {
    await clearDataset();
    await clearAaccActivities();
    flowchart.broken = false;
    window.location.hash = '';
  });

  it('lets newcomers explore the course before signing in', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByText(/Você já concluiu 24/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Semestre' }));
    expect(screen.getByText('Banco de Dados')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Planejar' }));
    expect(screen.getByText(/faltam 12 disciplinas/)).toBeInTheDocument();
    expect(await loadDataset()).toBeNull();
    await user.click(screen.getByRole('link', { name: 'Entrar com o e-Campus' }));
    expect(await screen.findByRole('button', { name: 'Entrar com o e-Campus' }, { timeout: 10000 })).toBeInTheDocument();
  });

  it('returns to sign-in after reading the privacy notice from the form', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/entrar';
    render(<App />);
    await user.click(await screen.findByRole('link', { name: 'Como tratamos seus dados' }));
    await user.click(await screen.findByRole('button', { name: 'Voltar' }));
    expect(await screen.findByRole('button', { name: 'Entrar com o e-Campus' })).toBeInTheDocument();
  });

  it('returns to the landing page when privacy was opened directly', async () => {
    window.location.hash = '#/privacidade';
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Como tratamos seus dados' }, { timeout: 10000 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(await screen.findByRole('link', { name: 'Usar histórico em PDF' })).toHaveAttribute('href', '#/historico');
  });

  it('[RF-3] falls back to the landing page when stored data is corrupted', async () => {
    await writeRawForTests({ version: STORAGE_VERSION, data: 42 });
    render(<App />);
    expect(await screen.findByRole('link', { name: 'Entrar com o e-Campus' })).toBeInTheDocument();
  });

  it('opens the dashboard with the stored dataset', async () => {
    await saveDataset({ curriculum: sampleCurriculum, transcript: sampleTranscript, semester: null }, { source: 'pdf', profileCourse: null, previous: null });
    render(<App />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Dá para se formar em 2027/1.' }, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.getAllByText('7,757').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Visão geral' })).toHaveAttribute('aria-current', 'page');
  });

  it('[reveal] plays the marker reveal once per dataset, not again after navigating back', async () => {
    await saveDataset({ curriculum: sampleCurriculum, transcript: sampleTranscript, semester: null }, { source: 'pdf', profileCourse: null, previous: null });
    render(<App />);
    await screen.findByRole('heading', { level: 2, name: 'Dá para se formar em 2027/1.' }, { timeout: 10000 });
    const band = document.querySelector('.marker-band');
    expect(band).toHaveAttribute('data-reveal');
    fireEvent.animationEnd(band!);
    // The reveal is marked done a moment after the band's sweep, once the overview bars have risen too.
    await waitFor(() => expect(document.querySelector('.marker-band')).not.toHaveAttribute('data-reveal'), { timeout: 2000 });

    await act(async () => {
      window.location.hash = '/disciplinas';
    });
    await waitFor(() => expect(screen.getByRole('link', { name: 'Disciplinas' })).toHaveAttribute('aria-current', 'page'));

    await act(async () => {
      window.location.hash = '/visao-geral';
    });
    await waitFor(() => expect(document.querySelector('.marker-band')).not.toBeNull());
    expect(document.querySelector('.marker-band')).not.toHaveAttribute('data-reveal');
  });

  it('[clear] confirming "Limpar dados" empties storage and returns to the sign-in', async () => {
    const user = userEvent.setup({ delay: null });
    await saveDataset({ curriculum: sampleCurriculum, transcript: sampleTranscript, semester: null }, { source: 'pdf', profileCourse: null, previous: null });
    render(<App />);
    await screen.findByRole('heading', { level: 2, name: 'Dá para se formar em 2027/1.' }, { timeout: 10000 });

    await user.click(screen.getByRole('button', { name: 'Mais opções' }));
    await user.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Limpar dados' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Limpar dados' }));

    expect(await screen.findByRole('button', { name: 'Entrar com o e-Campus' }, { timeout: 10000 })).toBeInTheDocument();
    expect(await loadDataset()).toBeNull();
  });

  it('[clear] the dialog warns that registered activities are erased too, and confirming removes them', async () => {
    const user = userEvent.setup({ delay: null });
    await saveDataset({ curriculum: sampleCurriculum, transcript: sampleTranscript, semester: null }, { source: 'pdf', profileCourse: null, previous: null });
    await saveAaccActivities([{ id: 'a1', description: 'Monitoria de cálculo', hours: 20, type: 'monitoria' }]);
    render(<App />);
    await screen.findByRole('heading', { level: 2, name: 'Dá para se formar em 2027/1.' }, { timeout: 10000 });

    await user.click(screen.getByRole('button', { name: 'Mais opções' }));
    await user.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Limpar dados' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(
      within(dialog).getByText(
        'O currículo, o histórico, as atividades complementares e o planejamento serão apagados deste navegador. Você pode enviar os PDFs de novo quando quiser.',
      ),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Limpar dados' }));

    expect(await screen.findByRole('button', { name: 'Entrar com o e-Campus' }, { timeout: 10000 })).toBeInTheDocument();
    await waitFor(async () => expect(await loadAaccActivities()).toEqual([]));
  });

  it('[reset] "Limpar dados e recomeçar" after a flowchart crash keeps the registered activities', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await saveDataset({ curriculum: sampleCurriculum, transcript: sampleTranscript, semester: null }, { source: 'pdf', profileCourse: null, previous: null });
    await saveAaccActivities([{ id: 'a1', description: 'Monitoria de cálculo', hours: 20, type: 'monitoria' }]);
    flowchart.broken = true;
    window.location.hash = '/fluxograma';
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Limpar dados e recomeçar' }, { timeout: 10000 }));

    await waitFor(async () => expect(await loadDataset()).toBeNull());
    expect(await loadAaccActivities()).toEqual([
      { id: 'a1', description: 'Monitoria de cálculo', hours: 20, type: 'monitoria' },
    ]);
  });
});
