import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AllClassesViewer from '../../src/AllClassesViewer';
import dataService from '../../src/services/dataService';
import { searchClasses } from '../../src/services/searchService';

vi.mock('../../src/services/dataService', () => ({
  default: {
    getAllClasses: vi.fn(),
    getAllDataGroups: vi.fn(),
    getAllCommonPatterns: vi.fn(),
    getCommonPatternsForSearch: vi.fn(),
    filterClassesForSearch: vi.fn(),
    filterDataGroupsForSearch: vi.fn(),
  },
}));

const mockDataService = dataService as any;

// The sidebar is what is under test; the detail pane only names the class it shows
vi.mock('../../src/SingleClassViewer', () => ({
  default: ({ className }: any) => <div data-testid="shown-class">{className}</div>,
}));
vi.mock('../../src/components/DataGroupViewer', () => ({ DataGroupViewer: () => null }));
vi.mock('../../src/components/CommonPatternsViewer', () => ({ default: () => null }));

const cls = (type: string) => ({
  type,
  container_name: type,
  is_deprecated: false,
  deprecated_properties: [],
  properties: {},
  relationships: {},
});

const classes = [cls('property'), cls('property_seed'), cls('address')];

const renderAt = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AllClassesViewer />
    </MemoryRouter>
  );

const search = (term: string) =>
  fireEvent.change(document.getElementById('search-input')!, { target: { value: term } });

// By text content: a matched name is split by its <mark>, so it is neither one text node
// nor, in jsdom, one word of the accessible name
const classLink = (name: string) =>
  screen.getAllByRole('link').find(link => link.textContent === name) ?? null;
const emptyState = () => document.querySelector('[data-slot="empty-state"]');
const resultsInfo = () => document.querySelector('[data-slot="results-info"]');

describe('AllClassesViewer - search with no or too little to match', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();

    mockDataService.getAllClasses.mockReturnValue(classes);
    mockDataService.getAllDataGroups.mockReturnValue([]);
    mockDataService.getAllCommonPatterns.mockReturnValue([]);
    mockDataService.getCommonPatternsForSearch.mockReturnValue([]);
    mockDataService.filterDataGroupsForSearch.mockReturnValue([]);
    mockDataService.filterClassesForSearch.mockImplementation((classes: any[], term: string) =>
      classes.filter(c => c.type.includes(term))
    );
  });

  it('offers "Clear search" when nothing matches', async () => {
    renderAt();
    search('zzzz');

    await waitFor(() => expect(screen.getByText('No matches found')).toBeInTheDocument());
    expect(screen.getByText(/Nothing in the lexicon matches “zzzz”/)).toBeInTheDocument();

    // getByText: the clear button in the input is also named "Clear search"
    fireEvent.click(screen.getByText('Clear search'));

    await waitFor(() => expect(classLink('property_seed')).toBeInTheDocument());
    expect(emptyState()).not.toBeInTheDocument();
  });

  it('keeps the entry on its own route and says "No matches" in the sidebar instead', async () => {
    renderAt('/class/property?q=zzzz');

    expect(resultsInfo()).toHaveTextContent('No matches');
    expect(screen.getByTestId('shown-class')).toHaveTextContent('property');
    expect(emptyState()).not.toBeInTheDocument();
  });

  it('treats a whitespace-only query as no search', () => {
    renderAt();
    search('   ');

    expect(mockDataService.filterClassesForSearch).not.toHaveBeenCalled();
    expect(classLink('property_seed')).toBeInTheDocument();
    expect(emptyState()).not.toBeInTheDocument();
    expect(resultsInfo()).not.toHaveTextContent(/to filter/);
  });

  it('hints at what is missing while the input is too short to search', () => {
    renderAt();

    search('p');
    expect(resultsInfo()).toHaveTextContent('Type 1 more character to filter');

    search('p !');
    expect(resultsInfo()).toHaveTextContent('Type at least 2 letters or digits to filter');

    // Too short to search: the list is untouched
    expect(mockDataService.filterClassesForSearch).not.toHaveBeenCalled();
    expect(classLink('property_seed')).toBeInTheDocument();
    expect(emptyState()).not.toBeInTheDocument();
  });
});

describe('search input robustness', () => {
  it('does not throw on regex-special or very long queries', () => {
    const all = classes as any;
    expect(searchClasses(all, '.*+?^${}()|[]\\')).toEqual([]);
    expect(searchClasses(all, '(property')).toHaveLength(2);
    expect(searchClasses(all, 'x'.repeat(300))).toEqual([]);
  });
});
