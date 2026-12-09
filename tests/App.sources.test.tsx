import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import App from '../src/App';

vi.mock('../src/AllClassesViewer', () => ({
  default: () => <div>Git working copy catalog</div>,
}));
vi.mock('../src/SingleClassViewer', () => ({
  default: () => <div>Git working copy class</div>,
}));
vi.mock('../src/HTMLViewer', () => ({ default: () => null }));
vi.mock('../src/LanguageHTMLViewer', () => ({ default: () => null }));
vi.mock('../src/CustomerAPIHTMLViewer', () => ({ default: () => null }));

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );

describe('app routing', () => {
  it('shows the repository-backed catalog at the default route without source tabs', () => {
    renderAt('/');
    expect(screen.getByText('Git working copy catalog')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Lexicon source' })).not.toBeInTheDocument();
  });
});
