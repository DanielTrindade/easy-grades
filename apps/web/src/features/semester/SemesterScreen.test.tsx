import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SemesterScreen } from './SemesterScreen';

describe('SemesterScreen', () => {
  it('invites the student to sign in when there is no term data', () => {
    render(<SemesterScreen semester={null} />);
    expect(screen.getByText('Entre com o e-Campus para ver notas e faltas do semestre.')).toBeInTheDocument();
  });
});
