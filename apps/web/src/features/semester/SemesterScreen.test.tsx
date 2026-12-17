import { sampleCurriculum } from '@easy-grades/core/fixtures';
import type { Curriculum, Evaluation, Semester, SemesterCourse } from '@easy-grades/core';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setPersistence } from '@/lib/storage';
import { SemesterScreen } from './SemesterScreen';
import { clearSemesterStorage, loadTermPlanned, loadUnseen, saveUnseen } from './semester-storage';

const template = sampleCurriculum.courses[0]!;
const curriculum: Curriculum = {
  ...sampleCurriculum,
  courses: [
    { ...template, code: 'ICC312', hours: { ...template.hours, total: 60 } },
    { ...template, code: 'ICC208', hours: { ...template.hours, total: 60 } },
    { ...template, code: 'ICC245', hours: { ...template.hours, total: 60 } },
  ],
};

const graded = (index: number, weight: number, grade: number): Evaluation => ({ index, weight, grade });
const pending = (index: number, weight: number): Evaluation => ({ index, weight, grade: null });
const course = (code: string, name: string, overrides: Partial<SemesterCourse>): SemesterCourse => ({
  code,
  name,
  classGroup: 'T01',
  evaluations: [],
  mee: null,
  pf: null,
  mf: null,
  absences: null,
  status: null,
  posted: false,
  ...overrides,
});

const semester: Semester = {
  year: 2026,
  period: '2',
  courseCode: 'IE17',
  courses: [
    course('ICC245', 'Banco de Dados II', { absences: 4, evaluations: [graded(1, 1, 8.5), graded(2, 1, 9), pending(3, 1)] }),
    course('ICC208', 'Estatística Aplicada', { absences: 6, evaluations: [graded(1, 1, 4), graded(2, 1, 6)] }),
    course('ICC312', 'Sistemas Distribuídos', { absences: 12, evaluations: [graded(1, 1, 6.5), graded(2, 1, 7), pending(3, 2)] }),
    course('XYZ999', 'Optativa de Outro Currículo', { absences: 4 }),
    course('ICC100', 'Gestão de Projetos', { absences: 2, evaluations: [graded(1, 1, 9)], status: 'AP', posted: true }),
  ],
};

beforeEach(async () => {
  setPersistence(true);
  await clearSemesterStorage();
});

const idle = () => ({ counted: new Set<string>(), applied: new Set<string>(), setCounted: vi.fn() });

function renderScreen(overrides: Partial<Parameters<typeof SemesterScreen>[0]> = {}) {
  return render(<SemesterScreen semester={semester} curriculum={curriculum} changes={[]} counting={idle()} {...overrides} />);
}

describe('SemesterScreen', () => {
  it('opens with what needs attention now', async () => {
    renderScreen();
    const now = await screen.findByRole('region', { name: 'Agora' });
    expect(within(now).getAllByRole('listitem')[0]).toHaveTextContent('Sistemas Distribuídos: só pode faltar mais 1 aula e precisa de 9,3 na P3.');
  });

  it('lists the open courses by risk, each with only absences and grade', async () => {
    renderScreen();
    const open = await screen.findByRole('region', { name: 'Em curso' });
    const rows = within(open).getAllByRole('button');
    expect(rows.map((row) => row.querySelector('[data-slot="course-name"]')?.textContent)).toEqual([
      'Sistemas Distribuídos',
      'Banco de Dados II',
      'Estatística Aplicada',
      'Optativa de Outro Currículo',
    ]);
    expect(rows[0]).toHaveTextContent('resta 1 aula');
    expect(rows[0]).toHaveTextContent('6,8');
    expect(within(rows[0]!).getByText('precisa 9,3 na P3')).toHaveClass('text-warning');
    expect(within(rows[0]!).getByText('resta 1 aula')).toHaveClass('text-warning');
  });

  it('shows the capitalised e-Campus names in title case, in the rows and in "Agora"', async () => {
    const shouting = { ...semester, courses: semester.courses.map((c) => ({ ...c, name: c.name.toLocaleUpperCase('pt-BR') })) };
    renderScreen({ semester: shouting });
    expect(await screen.findByText('Sistemas Distribuídos', { selector: '[data-slot="course-name"]' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Agora' })).toHaveTextContent('Sistemas Distribuídos: só pode faltar mais 1 aula');
  });

  it('shows only the absence count for a course outside the matrix [RF-5]', async () => {
    renderScreen();
    const row = (await screen.findByText('Optativa de Outro Currículo')).closest('button')!;
    expect(row).toHaveTextContent('4 faltas');
    expect(within(row).queryByRole('img')).not.toBeInTheDocument();
  });

  it('moves courses already in the transcript to their own group', async () => {
    renderScreen();
    const closed = await screen.findByRole('region', { name: 'Encerradas' });
    expect(closed).toHaveTextContent('Gestão de Projetos');
    expect(closed).toHaveTextContent('lançada no histórico');
  });

  it('marks courses with unseen news, then forgets them once seen', async () => {
    await saveUnseen(['ICC208']);
    renderScreen();
    const row = (await screen.findByText('Estatística Aplicada')).closest('button')!;
    expect(await within(row).findByText('novidade')).toBeInTheDocument();
    await waitFor(async () => expect(await loadUnseen()).toEqual([]));
  });

  it('opens the details of a course in a sheet', async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(await screen.findByRole('button', { name: /Sistemas Distribuídos/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Sistemas Distribuídos' });
    expect(sheet).toHaveTextContent('12 de 15');
    expect(sheet).toHaveTextContent('Média das avaliações');
    expect(within(sheet).getByText('P3').closest('li')).toHaveTextContent('precisa 9,3');
    expect(sheet).toHaveTextContent('Para passar direto (média 8): 9,3 na P3.');
    expect(sheet).toHaveTextContent('Se a média ficar abaixo de 8, vai para a final e precisa de 15 − 2 × média nela.');
  });

  it('shows a final already taken as its result, with nothing left to plan', async () => {
    const user = userEvent.setup();
    const taken = course('ICC312', 'Sistemas Distribuídos', {
      absences: 4,
      evaluations: [graded(1, 3, 6.5), graded(2, 3, 6), graded(3, 4, 9.78)],
      mee: 7.66,
      pf: 5,
      mf: 6.77,
    });
    renderScreen({ semester: { ...semester, courses: [taken] } });
    const row = await screen.findByRole('button', { name: /Sistemas Distribuídos/ });
    expect(row).toHaveTextContent('6,77');
    expect(row).toHaveTextContent('aprovado na final');
    expect(row).not.toHaveTextContent('precisa');
    await user.click(row);
    const sheet = await screen.findByRole('dialog', { name: 'Sistemas Distribuídos' });
    expect(sheet).toHaveTextContent('Fez a final (5,0) e passou com média final 6,77.');
    expect(within(sheet).queryByLabelText('Peso da avaliação prevista')).not.toBeInTheDocument();
  });

  it('offers to count a settled course as approved, and shows it once counted', async () => {
    const user = userEvent.setup();
    const setCounted = vi.fn();
    const settled = { ...semester, courses: [course('ICC245', 'Banco de Dados II', { absences: 4, evaluations: [graded(1, 1, 9), graded(2, 1, 8.6)], mee: 8.8 })] };
    const { rerender } = renderScreen({ semester: settled, counting: { counted: new Set(), applied: new Set(), setCounted } });
    await user.click(await screen.findByRole('button', { name: /Banco de Dados II/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Banco de Dados II' });
    expect(sheet).toHaveTextContent('As notas já garantem a aprovação, com 8,80.');
    await user.click(within(sheet).getByRole('button', { name: 'Contar como aprovada' }));
    expect(setCounted).toHaveBeenCalledWith('ICC245', true);

    rerender(<SemesterScreen semester={settled} curriculum={curriculum} changes={[]} counting={{ counted: new Set(['ICC245']), applied: new Set(['ICC245']), setCounted }} />);
    expect(within(screen.getByRole('dialog', { name: 'Banco de Dados II' })).getByRole('button', { name: 'Não contar mais' })).toBeInTheDocument();
    expect(screen.getByText('contando nas estatísticas')).toBeInTheDocument();
  });

  it('lets the student remove a mark that no longer counts', async () => {
    const user = userEvent.setup();
    const setCounted = vi.fn();
    renderScreen({ counting: { counted: new Set(['ICC312']), applied: new Set(), setCounted } });
    await user.click(await screen.findByRole('button', { name: /Sistemas Distribuídos/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Sistemas Distribuídos' });
    expect(sheet).toHaveTextContent('Marcada para contar, mas não está contando agora');
    await user.click(within(sheet).getByRole('button', { name: 'Remover a marcação' }));
    expect(setCounted).toHaveBeenCalledWith('ICC312', false);
    expect(screen.queryByText('contando nas estatísticas')).not.toBeInTheDocument();
  });

  it('does not offer counting while a grade is still open', async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(await screen.findByRole('button', { name: /Sistemas Distribuídos/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Sistemas Distribuídos' });
    expect(within(sheet).queryByRole('button', { name: 'Contar como aprovada' })).not.toBeInTheDocument();
  });

  it('adds a planned evaluation and recomputes the projection', async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(await screen.findByRole('button', { name: /Sistemas Distribuídos/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Sistemas Distribuídos' });
    await user.clear(within(sheet).getByLabelText('Peso da avaliação prevista'));
    await user.type(within(sheet).getByLabelText('Peso da avaliação prevista'), '1');
    await user.click(within(sheet).getByRole('button', { name: 'Adicionar avaliação prevista' }));
    expect(await within(sheet).findByText('Para passar direto (média 8): 8,9 nas que faltam.')).toBeInTheDocument();
    expect(await loadTermPlanned('2026/2')).toEqual({ ICC312: [{ weight: 1 }] });
  });

  it('invites the student to sign in without term data, and says when a term has no courses', () => {
    const { unmount } = render(<SemesterScreen semester={null} curriculum={curriculum} changes={[]} counting={idle()} />);
    expect(screen.getByText('Entre com o e-Campus para ver notas e faltas do semestre.')).toBeInTheDocument();
    unmount();
    const signedIn = render(<SemesterScreen semester={null} curriculum={curriculum} changes={[]} counting={idle()} signedIn />);
    expect(screen.getByText(/O e-Campus não trouxe notas e faltas de um período em curso/)).toBeInTheDocument();
    signedIn.unmount();
    renderScreen({ semester: { ...semester, courses: [] } });
    expect(screen.getByText('Nenhuma disciplina neste período.')).toBeInTheDocument();
  });
});
