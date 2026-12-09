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

const date: CommonPattern = {
  type: 'date',
  properties: { type: 'string', format: 'date', description: 'An ISO 8601 date' },
};

describe('CommonPatternsViewer', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      writable: true,
    });
  });

  it('shows every pattern open, with no toggle', () => {
    const { container } = render(<CommonPatternsViewer patterns={[currency, date]} />);

    expect(screen.getByRole('heading', { level: 2, name: 'currency' })).toBeInTheDocument();
    expect(container.querySelectorAll('[data-slot="item-body"]')).toHaveLength(2);
    expect(container.querySelector('[data-slot="item-toggle"]')).toBeNull();
    expect(screen.getByText('An amount with two decimal places')).toBeInTheDocument();
    expect(screen.getByText('Pattern:')).toBeInTheDocument();
  });

  it('copies the regex when its chip is clicked', async () => {
    render(<CommonPatternsViewer patterns={[currency]} />);

    const chip = screen.getByRole('button', { name: currency.properties.pattern });
    fireEvent.click(chip);

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('^\\d+\\.\\d{2}$');
    await waitFor(() => expect(chip).toHaveAttribute('data-copied'));
    // Only the chip that was clicked reports the copy
    expect(screen.getByRole('button', { name: 'currency' })).not.toHaveAttribute('data-copied');
  });
});
