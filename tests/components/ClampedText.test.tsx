import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ClampedText from '../../src/components/ClampedText';

// jsdom lays nothing out: say how tall the text is and how much of it shows
const layout = (scrollHeight: number, clientHeight: number) => {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(scrollHeight);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(clientHeight);
};

describe('ClampedText', () => {
  it('offers "Show more" only when the clamp hides something, and toggles', () => {
    layout(240, 80);
    render(<ClampedText>A long description</ClampedText>);
    const text = screen.getByText('A long description');
    expect(text).toHaveClass('line-clamp-3');

    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(text).not.toHaveClass('line-clamp-3');

    fireEvent.click(screen.getByRole('button', { name: 'Show less' }));
    expect(text).toHaveClass('line-clamp-3');
  });

  it('shows no control for text that fits, or text opened by a search match', () => {
    layout(80, 80);
    render(<ClampedText>Short</ClampedText>);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    layout(240, 80);
    render(<ClampedText defaultOpen>Matched</ClampedText>);
    expect(screen.getByText('Matched')).not.toHaveClass('line-clamp-3');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
