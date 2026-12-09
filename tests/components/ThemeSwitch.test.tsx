import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SiteHeader from '../../src/components/SiteHeader';

describe('the light/dark switch in the header', () => {
  beforeEach(() => {
    delete document.documentElement.dataset.theme;
  });

  const renderHeader = () =>
    render(
      <MemoryRouter>
        <SiteHeader />
      </MemoryRouter>
    );

  it('pins dark, remembers it, and drops the choice when switched back to the system scheme', () => {
    renderHeader();
    const toggle = screen.getByRole('switch', { name: 'Dark mode' });
    expect(toggle).toHaveAttribute('aria-checked', 'false'); // jsdom has no dark system scheme

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.setItem).toHaveBeenLastCalledWith('theme', 'dark'); // a mock, see setup.ts

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.removeItem).toHaveBeenLastCalledWith('theme');
  });

  it('starts from a stored choice', () => {
    document.documentElement.dataset.theme = 'dark';
    renderHeader();
    expect(screen.getByRole('switch', { name: 'Dark mode' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });
});
