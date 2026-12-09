import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CommonPatternsViewer from '../../src/components/CommonPatternsViewer';
import { CommonPattern } from '../../src/types/lexicon';

const currency: CommonPattern = {
  type: 'currency',
  properties: {
    type: 'string',
    pattern: '^\\d+\\.\\d{2}$',
    format: 'currency',
    description: 'An amount with two decimal places',
  },
};

describe('CommonPatternsViewer', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      writable: true,
    });
  });

  it('shows the pattern open, with no toggle', () => {
    const { container } = render(<CommonPatternsViewer pattern={currency} />);

    expect(screen.getByRole('heading', { level: 2, name: 'currency' })).toBeInTheDocument();
    expect(container.querySelectorAll('[data-slot="item-body"]')).toHaveLength(1);
    expect(container.querySelector('[data-slot="item-toggle"]')).toBeNull();
    expect(screen.getByText('An amount with two decimal places')).toBeInTheDocument();
    expect(screen.getByText('Pattern:')).toBeInTheDocument();
  });

  it('copies the regex when its chip is clicked', async () => {
    render(<CommonPatternsViewer pattern={currency} />);

    const chip = screen.getByRole('button', { name: currency.properties.pattern });
    fireEvent.click(chip);

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('^\\d+\\.\\d{2}$');
    await waitFor(() => expect(chip).toHaveAttribute('data-copied'));
    // Only the chip that was clicked reports the copy
    expect(screen.getByRole('button', { name: 'currency' })).not.toHaveAttribute('data-copied');
  });
});
