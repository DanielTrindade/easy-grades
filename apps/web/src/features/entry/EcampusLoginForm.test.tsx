import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EcampusLoginForm } from './EcampusLoginForm';
import { formatCpf } from './cpf-mask';

function setup(overrides: Partial<Parameters<typeof EcampusLoginForm>[0]> = {}) {
  const onSubmit = vi.fn();
  render(<EcampusLoginForm variant="entry" busy={false} online error={null} onSubmit={onSubmit} {...overrides} />);
  return { onSubmit, user: userEvent.setup() };
}

describe('formatCpf', () => {
  it('masks the digits as they are typed', () => {
    expect(formatCpf('123')).toBe('123');
    expect(formatCpf('1234')).toBe('123.4');
    expect(formatCpf('1234567890')).toBe('123.456.789-0');
    expect(formatCpf('123.456.789-09999')).toBe('123.456.789-09');
  });
});

describe('EcampusLoginForm', () => {
  it('lets the browser password manager recognise the fields', () => {
    setup();
    expect(screen.getByLabelText('CPF')).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText('CPF')).toHaveAttribute('inputmode', 'numeric');
    expect(screen.getByLabelText('Senha do e-Campus')).toHaveAttribute('autocomplete', 'current-password');
  });

  it('checks the CPF before calling the server', async () => {
    const { onSubmit, user } = setup();
    await user.type(screen.getByLabelText('CPF'), '12345678900');
    await user.type(screen.getByLabelText('Senha do e-Campus'), 'x');
    await user.click(screen.getByRole('button', { name: 'Entrar com o e-Campus' }));
    expect(screen.getByText('CPF inválido.')).toBeInTheDocument();
    expect(screen.getByLabelText('CPF')).toHaveAttribute('aria-invalid', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends the masked CPF, the password and the no-save choice', async () => {
    const { onSubmit, user } = setup();
    await user.type(screen.getByLabelText('CPF'), '12345678909');
    expect(screen.getByLabelText('CPF')).toHaveValue('123.456.789-09');
    await user.type(screen.getByLabelText('Senha do e-Campus'), 's3nha');
    await user.click(screen.getByRole('checkbox', { name: /Não salvar neste aparelho/ }));
    await user.click(screen.getByRole('button', { name: 'Entrar com o e-Campus' }));
    expect(onSubmit).toHaveBeenCalledWith({ cpf: '123.456.789-09', senha: 's3nha', ephemeral: true });
  });

  it('shows and hides the password', async () => {
    const { user } = setup();
    const password = screen.getByLabelText('Senha do e-Campus');
    expect(password).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(password).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Ocultar senha' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('tells where the password goes and links to the privacy page', () => {
    setup();
    expect(screen.getByText(/não fica guardada/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Como tratamos seus dados' })).toHaveAttribute('href', '#/privacidade');
  });

  it('marks the password field on a wrong password', () => {
    setup({ error: { code: 'ECAMPUS_AUTH', message: 'CPF ou senha incorretos.' } });
    expect(screen.getByLabelText('Senha do e-Campus')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('CPF ou senha incorretos.')).toBeInTheDocument();
  });

  it('explains the CPF limit in an amber notice', () => {
    setup({ error: { code: 'ECAMPUS_LOCK_GUARD', message: 'Muitas tentativas com este CPF.' } });
    const notice = screen.getByRole('alert');
    expect(notice).toHaveTextContent('Muitas tentativas com este CPF.');
    expect(notice).toHaveClass('bg-warning-tint');
  });

  it('cannot be sent offline, and refreshing hides the no-save choice', () => {
    setup({ online: false, variant: 'refresh' });
    expect(screen.getByRole('button', { name: 'Atualizar agora' })).toBeDisabled();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });
});
