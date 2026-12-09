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

  it('lists the patterns collapsed, each with a toggle that opens its body', () => {
    const { container } = render(<CommonPatternsViewer patterns={[currency, date]} />);

    expect(screen.getByRole('heading', { level: 3, name: 'currency' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'date' })).toBeInTheDocument();
    expect(container.querySelector('[data-slot="item-body"]')).toBeNull();
    const toggles = container.querySelectorAll('[data-slot="item-toggle"]');
    expect(toggles).toHaveLength(2);
    toggles.forEach(toggle => expect(toggle).toHaveAttribute('aria-expanded', 'false'));

    fireEvent.click(screen.getByRole('button', { name: 'Expand date' }));

    expect(screen.getByRole('button', { name: 'Collapse date' })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    expect(container.querySelectorAll('[data-slot="item-body"]')).toHaveLength(1);
    expect(container.querySelector('#pattern-body-date')).toHaveTextContent('An ISO 8601 date');
  });

  it('shows every body and no toggle with expandByDefault', () => {
    const { container } = render(
      <CommonPatternsViewer patterns={[currency, date]} expandByDefault />
    );

    expect(screen.getByRole('heading', { level: 2, name: 'currency' })).toBeInTheDocument();
    expect(container.querySelectorAll('[data-slot="item-body"]')).toHaveLength(2);
    expect(container.querySelector('[data-slot="item-toggle"]')).toBeNull();
    expect(screen.getByText('An amount with two decimal places')).toBeInTheDocument();
    expect(screen.getByText('Pattern:')).toBeInTheDocument();
  });

  it('copies the regex when its chip is clicked', async () => {
    render(<CommonPatternsViewer patterns={[currency]} expandByDefault />);

    const chip = screen.getByRole('button', { name: currency.properties.pattern });
    fireEvent.click(chip);

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('^\\d+\\.\\d{2}$');
    await waitFor(() => expect(chip).toHaveAttribute('data-copied'));
    // Only the chip that was clicked reports the copy
    expect(screen.getByRole('button', { name: 'currency' })).not.toHaveAttribute('data-copied');
  });

  it('says so when there are no patterns', () => {
    const { container } = render(<CommonPatternsViewer patterns={[]} />);

    expect(container.querySelector('[data-slot="no-results"]')).toHaveTextContent(
      'No common patterns found.'
    );
    expect(container.querySelector('[data-slot="item"]')).toBeNull();
  });
});
