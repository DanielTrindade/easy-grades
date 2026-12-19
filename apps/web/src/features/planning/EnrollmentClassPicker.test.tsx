import type { EnrollmentOffer } from '@easy-grades/core';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { EnrollmentClassPicker } from './EnrollmentClassPicker';

const offer: EnrollmentOffer = {
  courseCode: 'IE17',
  period: '2026/2',
  disciplines: [
    {
      code: 'ICC312',
      name: 'PROGRAMAÇÃO PARA WEB',
      classes: [
        { id: '9001', classGroup: '01', vacancies: 40, requests: 12 },
        { id: '9002', classGroup: '02', vacancies: 0, requests: 55 },
      ],
    },
    {
      code: 'ICC431',
      name: 'BANCO DE DADOS',
      classes: [{ id: '9010', classGroup: '01', vacancies: null, requests: null }],
    },
  ],
};

function renderPicker({
  initialSelected = [] as string[],
  plannedCodes = ['ICC312'],
  selectedLabels = undefined as Record<string, string> | undefined,
  busy = false,
} = {}) {
  const onSubmit = vi.fn();
  function Harness() {
    const [selected, setSelected] = useState(initialSelected);
    const [validationCode, setValidationCode] = useState('');
    return (
      <EnrollmentClassPicker
        offer={offer}
        plannedCodes={plannedCodes}
        selected={selected}
        selectedLabels={selectedLabels}
        validationCode={validationCode}
        busy={busy}
        onSelectionChange={setSelected}
        onValidationCodeChange={setValidationCode}
        onSubmit={onSubmit}
      />
    );
  }
  render(<Harness />);
  return { onSubmit };
}

describe('EnrollmentClassPicker', () => {
  it('lists the planned disciplines with their classes and seat counters', () => {
    renderPicker();
    expect(screen.getByRole('heading', { name: 'Turmas ofertadas' })).toBeInTheDocument();
    const firstClass = screen.getByRole('checkbox', { name: 'Selecionar turma 01 de ICC312' });
    expect(firstClass).toBeInTheDocument();
    expect(firstClass).toHaveAttribute('data-slot', 'checkbox');
    expect(screen.getByRole('checkbox', { name: 'Selecionar turma 02 de ICC312' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Selecionar turma 01 de ICC431' })).not.toBeInTheDocument();
    expect(screen.getByText('40 vagas · 12 solicitações')).toBeInTheDocument();
    expect(screen.getByText('0 vagas · 55 solicitações')).toBeInTheDocument();
    expect(screen.getByText('Programação para Web')).toBeInTheDocument();
  });

  it('adds classes in choice order and lets the student reorder and remove them', async () => {
    const user = userEvent.setup({ delay: null });
    renderPicker();
    await user.click(screen.getByRole('checkbox', { name: 'Selecionar turma 01 de ICC312' }));
    await user.click(screen.getByRole('checkbox', { name: 'Selecionar turma 02 de ICC312' }));

    const chosen = screen.getByRole('list', { name: 'Turmas escolhidas em ordem de prioridade' });
    expect(within(chosen).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('ICC312 · Programação para Web · Turma 01'),
      expect.stringContaining('ICC312 · Programação para Web · Turma 02'),
    ]);

    await user.click(screen.getByRole('button', { name: 'Subir prioridade de ICC312 · Programação para Web · Turma 02' }));
    expect(within(chosen).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('Turma 02'),
      expect.stringContaining('Turma 01'),
    ]);

    await user.click(screen.getByRole('button', { name: 'Remover ICC312 · Programação para Web · Turma 01 da solicitação' }));
    expect(within(chosen).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: 'Selecionar turma 01 de ICC312' })).not.toBeChecked();
  });

  it('pre-checks the classes of an existing request and disables moving past the edges', () => {
    renderPicker({ initialSelected: ['9001', '9002'] });
    expect(screen.getByRole('checkbox', { name: 'Selecionar turma 01 de ICC312' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Selecionar turma 02 de ICC312' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Subir prioridade de ICC312 · Programação para Web · Turma 01' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Descer prioridade de ICC312 · Programação para Web · Turma 02' })).toBeDisabled();
  });

  it('only submits with at least one class and a validation code, trimming the code', async () => {
    const user = userEvent.setup({ delay: null });
    const { onSubmit } = renderPicker();
    const submit = screen.getByRole('button', { name: 'Efetivar solicitação' });
    expect(submit).toBeDisabled();

    await user.click(screen.getByRole('checkbox', { name: 'Selecionar turma 01 de ICC312' }));
    expect(submit).toBeDisabled();
    await user.type(screen.getByLabelText('Código de validação'), '  ab12  ');
    expect(submit).toBeEnabled();
    await user.click(submit);
    expect(onSubmit).toHaveBeenCalledWith({ classes: ['9001'], validationCode: 'ab12' });
  });

  it('shows the cancel warning and the empty state when no planned class is on offer', () => {
    renderPicker({ plannedCodes: ['ICC999'] });
    expect(screen.getByText('Nenhuma disciplina do planejamento está ofertada neste período.')).toBeInTheDocument();
    expect(screen.getByText(/cancela as solicitações anteriores/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Efetivar solicitação' })).toBeDisabled();
  });

  it('locks every control and shows the busy label while sending', () => {
    renderPicker({ initialSelected: ['9001', '9002'], busy: true });
    expect(screen.getByRole('button', { name: 'Enviando…' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Selecionar turma 01 de ICC312' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Código de validação' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Descer prioridade de ICC312 · Programação para Web · Turma 01' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Subir prioridade de ICC312 · Programação para Web · Turma 02' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Remover ICC312 · Programação para Web · Turma 01 da solicitação' }),
    ).toBeDisabled();
  });

  it('labels an existing selection outside the offer without exposing its internal id', () => {
    renderPicker({
      initialSelected: ['7777'],
      selectedLabels: { '7777': 'ICC999 - DISCIPLINA DE OUTRO CURSO - Turma 01' },
    });
    const chosen = screen.getByRole('list', { name: 'Turmas escolhidas em ordem de prioridade' });
    expect(within(chosen).getByText(/ICC999 - DISCIPLINA DE OUTRO CURSO - Turma 01/)).toBeInTheDocument();
    expect(within(chosen).queryByText(/7777/)).not.toBeInTheDocument();
  });

  it('uses a neutral fallback instead of the raw id when an external selection has no label', () => {
    renderPicker({ initialSelected: ['7777'] });
    const chosen = screen.getByRole('list', { name: 'Turmas escolhidas em ordem de prioridade' });
    expect(within(chosen).getByText(/Turma fora da oferta atual/)).toBeInTheDocument();
    expect(within(chosen).queryByText(/7777/)).not.toBeInTheDocument();
  });
});
