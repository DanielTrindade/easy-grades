import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { EnrollmentPreview } from './EnrollmentPreview';

describe('EnrollmentPreview', () => {
  it('clears the simulated success status when the student edits the request', async () => {
    const user = userEvent.setup({ delay: null });
    render(<EnrollmentPreview />);

    await user.type(screen.getByLabelText('Código de validação'), 'ab12');
    await user.click(screen.getByRole('button', { name: 'Efetivar solicitação' }));
    expect(screen.getByRole('status')).toHaveTextContent('Prévia: 2 turmas marcadas');

    await user.click(screen.getByRole('checkbox', { name: 'Selecionar turma 01 de ICC412' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Efetivar solicitação' }));
    expect(screen.getByRole('status')).toHaveTextContent('Prévia: 3 turmas marcadas');

    await user.type(screen.getByLabelText('Código de validação'), 'x');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
