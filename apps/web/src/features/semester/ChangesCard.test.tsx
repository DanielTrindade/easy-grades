import type { Change } from '@easy-grades/core';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChangesCard } from './ChangesCard';

const subject = { courseCode: 'ICC208', courseName: 'Estatística Aplicada' };

describe('ChangesCard', () => {
  it('lists what changed since the previous update', () => {
    const changes: Change[] = [
      { ...subject, kind: 'grade', label: 'P2', from: null, to: 6 },
      { courseCode: 'ICC312', courseName: 'Sistemas Distribuídos', kind: 'absences', from: 10, to: 12 },
    ];
    render(<ChangesCard since={new Date(2025, 11, 14, 9, 10).toISOString()} changes={changes} />);
    expect(screen.getByRole('heading', { name: 'Novidades desde 14/12' })).toBeInTheDocument();
    expect(screen.getByText('Estatística Aplicada: saiu a P2 (6,0).')).toBeInTheDocument();
    expect(screen.getByText('Sistemas Distribuídos: faltas foram de 10 para 12.')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('→');
  });

  it('keeps long lists short', () => {
    const changes: Change[] = Array.from({ length: 8 }, (_, i) => ({ ...subject, kind: 'grade', label: `P${i + 1}`, from: null, to: 7 }));
    render(<ChangesCard since={new Date(2025, 11, 14).toISOString()} changes={changes} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByText('e mais 3 novidades.')).toBeInTheDocument();
  });
});
