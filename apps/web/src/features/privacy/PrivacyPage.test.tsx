import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PrivacyPage } from './PrivacyPage';

describe('PrivacyPage', () => {
  it('explains where the password and the data go', () => {
    render(<PrivacyPage contact="" onBack={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Sua senha' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'O que fica no seu aparelho' })).toBeInTheDocument();
    expect(screen.getByText(/Estados Unidos/)).toBeInTheDocument();
    expect(screen.getByText('Contato em breve.')).toBeInTheDocument();
  });

  it('links the contact address once the owner sets it', () => {
    render(<PrivacyPage contact="privacidade@example.org" onBack={vi.fn()} />);
    expect(screen.getByRole('link', { name: 'privacidade@example.org' })).toHaveAttribute('href', 'mailto:privacidade@example.org');
  });
});
