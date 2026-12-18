import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { SegmentedControl } from './SegmentedControl';

const ITEMS = [
  { value: 'period', content: 'Por período' },
  { value: 'category', content: 'Por categoria' },
] as const;

function Harness() {
  const [value, setValue] = useState<'period' | 'category'>('period');
  return <SegmentedControl label="Agrupar por" items={ITEMS} value={value} onValueChange={setValue} />;
}

describe('SegmentedControl', () => {
  it('is a capsule radiogroup with one raised indicator under the checked segment', () => {
    render(<Harness />);
    const group = screen.getByRole('radiogroup', { name: 'Agrupar por' });
    expect(group).toHaveClass('rounded-full');
    const checked = screen.getByRole('radio', { name: 'Por período' });
    expect(checked).toHaveAttribute('aria-checked', 'true');
    expect(checked).toHaveClass('rounded-full', 'min-h-11');
    const indicator = group.querySelector('[data-slot="segment-indicator"]');
    expect(indicator).toHaveClass('bg-surface', 'ring-1', 'ring-field');
    expect(indicator).toHaveStyle({ transform: 'translateX(0%)' });
  });

  it('slides the indicator to the segment that gets checked', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('radio', { name: 'Por categoria' }));
    const indicator = screen.getByRole('radiogroup').querySelector('[data-slot="segment-indicator"]');
    expect(indicator).toHaveStyle({ transform: 'translateX(100%)' });
  });

  it('moves the indicator at once when the arrow keys change the segment', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const indicator = screen.getByRole('radiogroup').querySelector('[data-slot="segment-indicator"]');
    await user.click(screen.getByRole('radio', { name: 'Por categoria' }));
    expect(indicator).not.toHaveAttribute('data-instant');
    await user.keyboard('{ArrowLeft}');
    expect(indicator).toHaveAttribute('data-instant');
    expect(indicator).toHaveStyle({ transform: 'translateX(0%)' });
  });

  it('keeps one tab stop and moves with the arrow keys', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.tab();
    expect(screen.getByRole('radio', { name: 'Por período' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Por categoria' })).toHaveFocus();
    expect(screen.getByRole('radio', { name: 'Por categoria' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'Por período' })).toHaveAttribute('tabindex', '-1');
  });
});
