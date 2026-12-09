import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../../src/App';
import { scrollBehavior } from '../../src/utils/a11y';

// Real data and real components on purpose: landmarks, the heading outline and
// accessible names only mean something on the page as it actually renders.
const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );

const all = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector));

const expectSoundOutline = () => {
  const headings = all('h1, h2, h3, h4, h5, h6');
  const levels = headings.map(h => Number(h.tagName[1]));
  const outline = headings.map(h => `${h.tagName.toLowerCase()} "${h.textContent}"`);
  expect(levels[0]).toBe(1);
  expect(levels.filter(level => level === 1)).toHaveLength(1);
  // A heading may go one level deeper than the one before it, never more
  const skips = outline.filter((_, i) => i > 0 && levels[i] - levels[i - 1] > 1);
  expect(
    skips.map(heading => `${heading} after ${outline[outline.indexOf(heading) - 1]}`),
    `levels ${levels}`
  ).toEqual([]);
};

const expectEveryControlNamed = () => {
  const controls = all('button, a[href], input, select, textarea');
  expect(controls.length).toBeGreaterThan(0);
  controls.forEach(control => expect(control).toHaveAccessibleName());
};

const sidebar = () => screen.getByRole('navigation', { name: 'Lexicon' });

const expectLandmarks = () => {
  expect(document.querySelectorAll('header')).toHaveLength(1);
  expect(document.querySelectorAll('main')).toHaveLength(1);
  expect(document.querySelector('main')).toHaveAttribute('id', 'main-content');
  expect(sidebar()).toBeInTheDocument();
  expect(within(screen.getByRole('search')).getByLabelText('Search')).toHaveAttribute(
    'id',
    'search-input'
  );
  // More than one <nav> on a class page: each needs a name of its own
  const navNames = all('nav').map(nav => nav.getAttribute('aria-label'));
  expect(navNames.every(Boolean)).toBe(true);
  expect(new Set(navNames).size).toBe(navNames.length);
};

/** The one sidebar link marked as the entry on show. */
const currentLink = () => {
  const current = all('[aria-current]');
  expect(current).toHaveLength(1);
  expect(current[0]).toHaveAttribute('aria-current', 'page');
  expect(sidebar()).toContainElement(current[0]);
  return current[0];
};

const liveRegion = () => document.getElementById('live-region')!;

const search = (term: string) =>
  fireEvent.change(document.getElementById('search-input')!, { target: { value: term } });

afterEach(() => vi.unstubAllGlobals());

// `entry` is the sidebar link of the entry in the URL; without one the first link is shown
const pages = [
  { path: '/', entry: null },
  { path: '/?q=address', entry: null },
  { path: '/class/property', entry: '/class/property' },
  { path: '/group/County', entry: '/group/County' },
  { path: '/pattern/currency', entry: '/pattern/currency' },
];

describe.each(pages)('accessibility - $path', ({ path, entry }) => {
  it('has the landmarks and names every control', () => {
    renderAt(path);
    expectLandmarks();
    expectEveryControlNamed();
  });

  it('has one h1 and a heading outline that skips no level', () => {
    renderAt(path);
    expectSoundOutline();
  });

  it('marks the link of the entry on show as the current page', () => {
    renderAt(path);
    const current = currentLink();
    expect(current).toHaveTextContent(document.querySelector('main h2')!.textContent!);
    if (entry) expect(current).toHaveAttribute('href', entry);
    else expect(current).toBe(sidebar().querySelector('ul a'));
  });
});

describe('accessibility - landing page', () => {
  it('offers a skip link that moves focus to the main content', () => {
    renderAt('/');
    const skipLink = screen.getByText('Skip to content');
    expect(skipLink).toHaveAttribute('href', '#main-content');
    expect(document.querySelector('a, button, input, select')).toBe(skipLink);
    fireEvent.click(skipLink);
    expect(document.querySelector('main')).toHaveFocus();
  });

  it('announces the result count once typing settles, not per keystroke', async () => {
    renderAt('/');
    expect(liveRegion()).toHaveAttribute('role', 'status');
    await waitFor(() => expect(liveRegion()).toHaveTextContent(/\d+ class/), { timeout: 2000 });
    const before = liveRegion().textContent;

    search('address');
    // The list has already narrowed to the matches while the region still holds the old count
    await waitFor(() => expect(sidebar().querySelector('mark')).toBeInTheDocument());
    expect(liveRegion()).toHaveTextContent(before!);

    await waitFor(() => expect(liveRegion()).not.toHaveTextContent(before!), { timeout: 2000 });
    expect(liveRegion()).toHaveTextContent(/\d+ class/);
  });

  it('labels each sidebar section by its heading and names every link in it', () => {
    renderAt('/');
    const sections = all('nav[aria-label="Lexicon"] section');
    expect(sections.map(section => section.querySelector('h2')!.textContent)).toEqual([
      'Classes',
      'Data groups',
      'Patterns',
    ]);
    sections.forEach(section => {
      expect(section).toHaveAccessibleName(section.querySelector('h2')!.textContent!);
      const links = within(section).getAllByRole('link');
      links.forEach(link => {
        expect(link.closest('li')).toBeInTheDocument();
        expect(link).toHaveAccessibleName();
        expect(link.getAttribute('href')).toMatch(/^\/(class|group|pattern)\/./);
      });
    });
  });

  it('moves the current page to the entry a sidebar link opens', () => {
    renderAt('/');
    const link = within(sidebar()).getByRole('link', { name: 'County' });
    expect(link).not.toHaveAttribute('aria-current');

    fireEvent.click(link);

    expect(currentLink()).toBe(within(sidebar()).getByRole('link', { name: 'County' }));
    expect(document.querySelector('main h2')).toHaveTextContent('County');
  });
});

describe('accessibility - class page', () => {
  it('states the expanded state on every disclosure toggle in the card body', () => {
    renderAt('/class/property');
    const toggles = all(
      '[data-slot="search-show-all-toggle"], [data-slot^="deprecated-"][data-slot$="-toggle"]'
    );
    expect(toggles.length).toBeGreaterThan(0);
    toggles.forEach(toggle => expect(toggle).toHaveAttribute('aria-expanded'));
  });

  it('announces a copy through the live region', async () => {
    renderAt('/class/property');
    const pill = document.querySelector<HTMLElement>('[data-slot="enum-value"]')!;
    const value = pill.textContent!;
    fireEvent.click(pill);
    await waitFor(() => expect(liveRegion()).toHaveTextContent(`Copied ${value}`));
  });

  it.each(['/class/no_such_class', '/group/no_such_group'])(
    'keeps the landmarks, one h1 and no current page when %s does not exist',
    path => {
      renderAt(path);
      expectLandmarks();
      expectSoundOutline();
      expectEveryControlNamed();
      expect(document.querySelector('[data-slot="error-message"] h2')).toBeInTheDocument();
      expect(all('[aria-current]')).toHaveLength(0);
    }
  );
});

describe('scrollBehavior', () => {
  it('scrolls instantly when the user prefers reduced motion', () => {
    expect(scrollBehavior()).toBe('smooth');
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    expect(scrollBehavior()).toBe('auto');
  });
});
