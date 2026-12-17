import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import AllClassesViewer from '../../src/AllClassesViewer';

// Real dataService and router; the entry's own content is not what is under test
vi.mock('../../src/components/LexiconClassViewer', () => ({ default: () => null }));
vi.mock('../../src/components/DataGroupViewer', () => ({ DataGroupViewer: () => null }));
vi.mock('../../src/components/CommonPatternsViewer', () => ({ default: () => null }));

const Probe = () => {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="url">{location.pathname + location.search}</output>
      <button onClick={() => navigate(-1)}>probe back</button>
      <Link to="/?q=deed">probe link</Link>
    </>
  );
};

const renderAt = (...entries: string[]) =>
  render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <Probe />
      <Routes>
        <Route path="/before" element={<p>previous page</p>} />
        {/* As in App.tsx: one shell for the list and every entry */}
        <Route path="*" element={<AllClassesViewer />} />
      </Routes>
    </MemoryRouter>
  );

const searchInput = () => document.getElementById('search-input') as HTMLElement;
const url = () => screen.getByTestId('url').textContent;

describe('AllClassesViewer URL state', () => {
  it('restores the query from the URL', () => {
    renderAt('/?q=address');

    expect(searchInput()).toHaveValue('address');
  });

  it('starts from an empty query and keeps it out of the URL', () => {
    renderAt('/');

    expect(searchInput()).toHaveValue('');
    expect(url()).toBe('/');
  });

  it('writes the query to the URL and drops it again when it is empty', async () => {
    renderAt('/');

    fireEvent.change(searchInput(), { target: { value: 'tax' } });
    await waitFor(() => expect(url()).toBe('/?q=tax'));

    fireEvent.change(searchInput(), { target: { value: '' } });
    await waitFor(() => expect(url()).toBe('/'));
  });

  it('replaces the history entry while typing on the list, so Back leaves the page', async () => {
    renderAt('/before', '/');

    for (const value of ['t', 'ta', 'tax']) {
      fireEvent.change(searchInput(), { target: { value } });
    }
    await waitFor(() => expect(url()).toBe('/?q=tax'));

    fireEvent.click(screen.getByText('probe back'));
    await waitFor(() => expect(screen.getByText('previous page')).toBeInTheDocument());
  });

  it('leads back to the list when a query is typed on an entry page, as a new history entry', async () => {
    renderAt('/class/normalized_address');

    fireEvent.change(searchInput(), { target: { value: 't' } });
    await waitFor(() => expect(url()).toBe('/?q=t'));

    // Only leaving the entry adds to the history; the rest of the typing replaces
    fireEvent.change(searchInput(), { target: { value: 'tax' } });
    await waitFor(() => expect(url()).toBe('/?q=tax'));

    fireEvent.click(screen.getByText('probe back'));
    await waitFor(() => expect(url()).toBe('/class/normalized_address'));
    expect(searchInput()).toHaveValue('');
  });

  it('keeps the query when a sidebar link opens an entry', async () => {
    renderAt('/?q=address');

    // By text content: the match is wrapped in a <mark>, which jsdom reads as a separate word
    fireEvent.click(
      screen.getAllByRole('link').find(link => link.textContent === 'normalized_address')!
    );

    await waitFor(() => expect(url()).toBe('/class/normalized_address?q=address'));
    expect(searchInput()).toHaveValue('address');
  });

  it('says under a search result where it matched, unless its name did', () => {
    renderAt('/?q=zip');

    const results = screen.getAllByRole('link').filter(link => link.closest('#lexicon-nav'));
    expect(results[0]).toHaveTextContent(/^normalized_address/);
    expect(results[0].querySelector('[data-slot="match-hint"]')).toHaveTextContent(
      'plus_four_postal_code (description)'
    );

    renderAt('/?q=parcel');
    const parcel = screen.getAllByRole('link').find(link => link.textContent === 'parcel')!;
    expect(parcel.querySelector('[data-slot="match-hint"]')).toBeNull();
  });

  it('moves the keyboard focus to the entry when a link opens one, not on load', async () => {
    renderAt('/class/deed');
    const main = document.getElementById('main-content');
    expect(main).not.toHaveFocus();

    fireEvent.click(
      screen.getAllByRole('link').find(link => link.textContent === 'normalized_address')!
    );

    await waitFor(() => expect(url()).toBe('/class/normalized_address'));
    expect(main).toHaveFocus();
  });

  it('follows the URL when it changes without leaving the page', async () => {
    renderAt('/?q=tax');

    fireEvent.click(screen.getByText('probe link'));

    await waitFor(() => expect(searchInput()).toHaveValue('deed'));
    expect(url()).toBe('/?q=deed');
  });

  it('still loads an old link that names a category', () => {
    renderAt('/?q=address&tag=all');

    expect(searchInput()).toHaveValue('address');
    expect(
      screen.getAllByRole('link').some(link => link.textContent === 'normalized_address')
    ).toBe(true);
  });
});
