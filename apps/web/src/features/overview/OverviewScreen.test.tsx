import { sampleCurriculum, sampleTranscript } from '@easy-grades/core/fixtures';
import type { Semester } from '@easy-grades/core';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { analyze } from '@/lib/use-analysis';
import { OverviewScreen } from './OverviewScreen';

const data = { curriculum: sampleCurriculum, transcript: sampleTranscript };

function renderOverview(extra: { semester?: Semester | null; transcript?: typeof sampleTranscript } = {}) {
  const input = { ...data, ...extra };
  return render(<OverviewScreen data={input} analysis={analyze(input)} reveal={false} onRevealed={vi.fn()} />);
}

describe('OverviewScreen', () => {
  it('leads with when the student can graduate, what it takes and the pace', () => {
    renderOverview();
    expect(screen.getByRole('heading', { level: 2, name: 'Dá para se formar em 2027/1.' })).toBeInTheDocument();
    expect(screen.getByText(/faltam Trabalho de Conclusão de Curso, Projetos Práticos em Engenharia de Software, 60 h de eletivas/)).toBeInTheDocument();
    expect(screen.getByText(/No seu ritmo de hoje, a formatura fica para 2028\/1, um período depois do ideal/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /64,69% do curso concluído; aprovando o semestre, 77,82%/ })).toBeInTheDocument();
    expect(screen.getByText('Meta de 75%: ao fim deste semestre, se aprovar tudo.')).toBeInTheDocument();
  });

  it('draws the path to graduation term by term', () => {
    renderOverview();
    const path = screen.getByRole('img', { name: /2024\/1: 690 h aprovadas/ });
    expect(path).toHaveAccessibleName(/2024\/2: 540 h aprovadas e 60 h reprovadas/);
    expect(path).toHaveAccessibleName(/2026\/2: 420 h em curso; 2027\/1: 500 h para se formar; 2028\/1: formatura no ritmo de hoje/);
  });

  it('lists what is left in one place, with the courses named and the next action', () => {
    renderOverview();
    const left = screen.getByRole('region', { name: 'O que falta' });
    expect(left).toHaveTextContent('1.130 h de 3.200 h');
    expect(within(left).getByText(/Depois deste semestre: Trabalho de Conclusão de Curso e Projetos Práticos/)).toBeInTheDocument();
    expect(within(left).getByRole('link', { name: 'Ver no fluxograma' })).toHaveAttribute('href', '#/fluxograma');
    expect(within(left).getByText('180 h em curso; depois delas, faltam 140 h.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Montar o próximo semestre' })).toHaveAttribute('href', '#/planejamento');
  });

  it('opens the activities form in a sheet', async () => {
    const user = userEvent.setup();
    renderOverview();
    await user.click(screen.getByRole('button', { name: 'Registrar atividade' }));
    expect(await screen.findByRole('dialog', { name: 'Atividades complementares' })).toBeInTheDocument();
  });

  it('turns the CR into a target: the average the remaining courses need', async () => {
    const user = userEvent.setup();
    renderOverview();
    const card = screen.getByRole('region', { name: 'Coeficiente de rendimento' });
    expect(within(card).getByRole('radio', { name: '8,0' })).toHaveAttribute('aria-checked', 'true');
    expect(card).toHaveTextContent('Para se formar com 8,0, sua média nas que faltam precisa ser 9,1.');
    await user.click(within(card).getByRole('radio', { name: '8,5' }));
    expect(card).toHaveTextContent('8,5 não dá mais: 8,186 é o máximo, com 10 em todas as que faltam.');
    expect(within(card).getByRole('img', { name: /CR acumulado por período: 2024\/1, 8,089/ })).toBeInTheDocument();
  });

  it('says the targets start from the transcript CR when the e-Campus shows another one', () => {
    renderOverview({ transcript: { ...sampleTranscript, officialCr: 7.8 } });
    const card = screen.getByRole('region', { name: 'Coeficiente de rendimento' });
    expect(card).toHaveTextContent('7,800');
    expect(card).toHaveTextContent('Pelas notas do histórico, o CR é 7,757; as metas partem dele.');
  });

  it('answers how the grades go, with failures framed as recovery', () => {
    renderOverview();
    const card = screen.getByRole('region', { name: 'Notas' });
    expect(card).toHaveTextContent('Metade das suas 37 notas é 8,05 ou mais; 6 chegam a 9 ou mais.');
    expect(card).toHaveTextContent(/a última em 2025\/2\. Desde então, 1 período sem reprovar\./);
    expect(card).not.toHaveTextContent('DO060');
    expect(document.body).not.toHaveTextContent('1.124');
  });

  it('keeps the official table and ENADE folded away', async () => {
    const user = userEvent.setup();
    renderOverview();
    const reference = screen.getByRole('region', { name: 'Referência' });
    const table = within(reference).getByText('Tabela oficial de integralização').closest('details')!;
    expect(table).not.toHaveAttribute('open');
    await user.click(within(reference).getByText('Tabela oficial de integralização'));
    expect(table).toHaveAttribute('open');
    expect(within(table).getByRole('table', { name: 'Integralização oficial' })).toBeInTheDocument();
  });

  it('links a one-line summary of the term to the Semestre when there are term grades', () => {
    const semester: Semester = {
      year: 2026,
      period: '2',
      courseCode: sampleTranscript.courseCode,
      courses: [
        { code: 'ICC330', name: 'X', classGroup: 'T01', evaluations: [{ index: 1, weight: 1, grade: 9 }], mee: 9, pf: null, mf: null, absences: 2, status: null, posted: false },
      ],
    };
    renderOverview({ semester });
    expect(screen.getByRole('link', { name: 'Semestre: 1 de 1 encaminhadas' })).toHaveAttribute('href', '#/semestre');
  });
});
