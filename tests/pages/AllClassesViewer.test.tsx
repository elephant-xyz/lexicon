import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AllClassesViewer from '../../src/AllClassesViewer';

// The shell reads the tags once, when its module loads, so they are fixed here (hoisted:
// the vi.mock factory uses them)
const mockTags = vi.hoisted(() => [
  { name: 'blockchain', classes: ['BlockchainClass'] },
  { name: 'realestate', classes: ['RealEstateClass'] },
  { name: 'education', classes: ['EducationClass'] },
]);

// Mock the dataService
vi.mock('../../src/services/dataService', () => ({
  default: {
    getTags: vi.fn(() => mockTags),
    getAllClasses: vi.fn(),
    getClassesForTag: vi.fn(),
    getAllDataGroups: vi.fn(),
    getDataGroupsForTag: vi.fn(),
    getAllCommonPatterns: vi.fn(),
    getCommonPatternsForSearch: vi.fn(),
    filterClassesForSearch: vi.fn(),
    filterDataGroupsForSearch: vi.fn(),
  },
}));

// Get the mocked dataService
import dataService from '../../src/services/dataService';
const mockDataService = dataService as any;

// Mock the three detail components: each reports the entry and the search term it was given
vi.mock('../../src/SingleClassViewer', () => ({
  default: ({ className, searchTerm }: any) => (
    <div data-testid="single-class-viewer">
      <div>Class: {className}</div>
      <div>Search: {searchTerm || 'none'}</div>
    </div>
  ),
}));

vi.mock('../../src/components/DataGroupViewer', () => ({
  DataGroupViewer: ({ dataGroups, searchTerm }: any) => (
    <div data-testid="data-group-viewer">
      <div>DataGroups: {dataGroups.map((group: any) => group.label).join(', ')}</div>
      <div>Search: {searchTerm || 'none'}</div>
    </div>
  ),
}));

vi.mock('../../src/components/CommonPatternsViewer', () => ({
  default: ({ patterns, searchTerm }: any) => (
    <div data-testid="common-patterns-viewer">
      <div>Patterns: {patterns.map((pattern: any) => pattern.type).join(', ')}</div>
      <div>Search: {searchTerm || 'none'}</div>
    </div>
  ),
}));

const mockClasses = [
  {
    type: 'BlockchainClass',
    container_name: 'blockchain.container',
    is_deprecated: false,
    deprecated_properties: [],
    properties: { id: { type: 'string', comment: 'ID' } },
    relationships: {},
  },
  {
    type: 'RealEstateClass',
    container_name: 'realestate.container',
    is_deprecated: false,
    deprecated_properties: [],
    properties: { price: { type: 'number', comment: 'Price' } },
    relationships: {},
  },
];

const mockDataGroups = [
  {
    label: 'Test Data Group',
    relationships: [{ from: 'A', to: 'B' }],
  },
];

const mockPatterns = [{ type: 'currency', properties: { type: 'string', description: 'Money' } }];

// The shell reads the entry from the path itself, so it needs a router but no routes
const renderAt = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AllClassesViewer />
    </MemoryRouter>
  );

const sidebar = () => within(screen.getByRole('navigation', { name: 'Lexicon' }));
const detail = () => screen.getByRole('main');

describe('AllClassesViewer - Simplified', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Mock window.scrollTo
    window.scrollTo = vi.fn();

    // Default mock implementations
    mockDataService.getAllClasses.mockReturnValue(mockClasses);
    mockDataService.getClassesForTag.mockReturnValue(mockClasses);
    mockDataService.getAllDataGroups.mockReturnValue(mockDataGroups);
    mockDataService.getDataGroupsForTag.mockReturnValue(mockDataGroups);
    mockDataService.getAllCommonPatterns.mockReturnValue(mockPatterns);
    mockDataService.getCommonPatternsForSearch.mockReturnValue(mockPatterns);
    mockDataService.filterClassesForSearch.mockReturnValue(mockClasses);
    mockDataService.filterDataGroupsForSearch.mockReturnValue(mockDataGroups);
  });

  describe('Initial Rendering', () => {
    it('should render the header with the title linking home', () => {
      renderAt();

      const title = screen.getByRole('heading', { level: 1, name: 'Elephant Lexicon' });
      expect(within(title).getByRole('link')).toHaveAttribute('href', '/');
    });

    it('should render the external link with correct attributes', () => {
      renderAt();

      const elephantLink = screen.getByText('elephant.xyz').closest('a');

      expect(elephantLink).toHaveAttribute('href', 'https://elephant.xyz');
      expect(elephantLink).toHaveAttribute('target', '_blank');
    });

    it('should scroll to top on mount, unless the URL names a property', () => {
      renderAt();
      expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });

      vi.mocked(window.scrollTo).mockClear();
      renderAt('/class/BlockchainClass#BlockchainClass-id');
      expect(window.scrollTo).not.toHaveBeenCalled();
    });

    it('should start with blockchain tag selected by default', () => {
      renderAt();

      expect(mockDataService.getClassesForTag).toHaveBeenCalledWith('blockchain');
      expect(mockDataService.getDataGroupsForTag).toHaveBeenCalledWith('blockchain');
    });
  });

  describe('Tag Selection', () => {
    it('should render tag selector dropdown', () => {
      renderAt();

      expect(screen.getByText('All Classes')).toBeInTheDocument();
      expect(screen.getByText('Blockchain')).toBeInTheDocument();
      expect(screen.getByText('Realestate')).toBeInTheDocument();
      expect(screen.getByText('Education')).toBeInTheDocument();
    });

    it('should select all classes when "All" tag is selected', async () => {
      renderAt();

      const tagSelect = screen.getByLabelText('Category');
      fireEvent.change(tagSelect, { target: { value: 'all' } });

      await waitFor(() => {
        expect(mockDataService.getAllClasses).toHaveBeenCalled();
      });
    });

    it('should filter classes by tag when tag is selected', async () => {
      renderAt();

      const tagSelect = screen.getByLabelText('Category');
      fireEvent.change(tagSelect, { target: { value: 'realestate' } });

      await waitFor(() => {
        expect(mockDataService.getClassesForTag).toHaveBeenCalledWith('realestate');
        expect(mockDataService.getDataGroupsForTag).toHaveBeenCalledWith('realestate');
      });
    });

    it('should have blockchain selected by default', () => {
      renderAt();

      const tagSelect = screen.getByLabelText('Category') as HTMLSelectElement;
      expect(tagSelect.value).toBe('blockchain');
    });
  });

  describe('Search Functionality', () => {
    it('should render search input', () => {
      renderAt();

      expect(
        screen.getByPlaceholderText('Search classes, properties, enums, or relationships...')
      ).toBeInTheDocument();
    });

    it('should filter results when searching', async () => {
      renderAt();

      const searchInput = screen.getByLabelText('Search');
      fireEvent.change(searchInput, { target: { value: 'blockchain' } });

      await waitFor(() => {
        expect(mockDataService.filterClassesForSearch).toHaveBeenCalledWith(
          mockClasses,
          'blockchain'
        );
        expect(mockDataService.filterDataGroupsForSearch).toHaveBeenCalledWith(
          mockDataGroups,
          'blockchain'
        );
      });
    });

    it('should filter on 2-character queries and keep the list at 1 character', async () => {
      renderAt();

      const searchInput = screen.getByLabelText('Search');
      fireEvent.change(searchInput, { target: { value: 'i' } });

      // 1 char should NOT filter the list
      expect(mockDataService.filterClassesForSearch).not.toHaveBeenCalled();
      expect(sidebar().getByRole('link', { name: 'RealEstateClass' })).toBeInTheDocument();
      expect(document.querySelector('[data-slot="results-info"]')).toHaveTextContent(
        /Type 1 more character to filter/i
      );

      fireEvent.change(searchInput, { target: { value: 'id' } });
      await waitFor(() => {
        expect(mockDataService.filterClassesForSearch).toHaveBeenCalledWith(mockClasses, 'id');
      });
    });

    it('should clear search via clear button and Escape key', async () => {
      renderAt();

      const searchInput = screen.getByLabelText('Search');
      fireEvent.change(searchInput, { target: { value: 'test' } });

      const clearButton = screen.getByTitle('Clear search');
      fireEvent.click(clearButton);
      expect(searchInput).toHaveValue('');

      fireEvent.change(searchInput, { target: { value: 'test' } });
      fireEvent.keyDown(searchInput, { key: 'Escape' });
      expect(searchInput).toHaveValue('');
    });

    it('should show search results count', async () => {
      renderAt();

      // Read by screen readers (format: "1 data group, 2 classes, 1 pattern")
      expect(screen.getByText(/1 data group, 2 classes, 1 pattern/)).toBeInTheDocument();
    });
  });

  describe('Sidebar', () => {
    it('should list classes, data groups and patterns as links under their headings', () => {
      renderAt();

      expect(
        sidebar()
          .getAllByRole('heading', { level: 2 })
          .map(heading => heading.textContent)
      ).toEqual(['Classes', 'Data groups', 'Patterns']);
      expect(sidebar().getByRole('link', { name: 'BlockchainClass' })).toHaveAttribute(
        'href',
        '/class/BlockchainClass'
      );
      expect(sidebar().getByRole('link', { name: 'Test Data Group' })).toHaveAttribute(
        'href',
        '/group/Test%20Data%20Group'
      );
      expect(sidebar().getByRole('link', { name: 'currency' })).toHaveAttribute(
        'href',
        '/pattern/currency'
      );
    });

    it('should keep the query and category in every link', () => {
      renderAt('/class/RealEstateClass?q=test&tag=all');

      expect(sidebar().getByRole('link', { name: 'BlockchainClass' })).toHaveAttribute(
        'href',
        '/class/BlockchainClass?q=test&tag=all'
      );
      expect(sidebar().getByRole('link', { name: 'Test Data Group' })).toHaveAttribute(
        'href',
        '/group/Test%20Data%20Group?q=test&tag=all'
      );
      expect(sidebar().getByRole('link', { name: 'currency' })).toHaveAttribute(
        'href',
        '/pattern/currency?q=test&tag=all'
      );
      expect(screen.getByRole('link', { name: 'Back to list' })).toHaveAttribute(
        'href',
        '/?q=test&tag=all'
      );
    });

    it('should mark only the shown entry as the current page', () => {
      renderAt('/group/Test%20Data%20Group');

      const current = sidebar()
        .getAllByRole('link')
        .filter(link => link.getAttribute('aria-current') === 'page');
      expect(current).toHaveLength(1);
      expect(current[0]).toHaveTextContent('Test Data Group');
    });
  });

  describe('Detail Pane', () => {
    it('should show the first entry of the list at /', () => {
      renderAt();

      expect(within(detail()).getByTestId('single-class-viewer')).toHaveTextContent(
        'Class: BlockchainClass'
      );
      expect(sidebar().getByRole('link', { name: 'BlockchainClass' })).toHaveAttribute(
        'aria-current',
        'page'
      );
      expect(screen.queryByRole('link', { name: 'Back to list' })).not.toBeInTheDocument();
    });

    it('should show the class in the URL', () => {
      renderAt('/class/RealEstateClass');

      expect(within(detail()).getByTestId('single-class-viewer')).toHaveTextContent(
        'Class: RealEstateClass'
      );
      expect(screen.queryByTestId('data-group-viewer')).not.toBeInTheDocument();
      expect(screen.queryByTestId('common-patterns-viewer')).not.toBeInTheDocument();
    });

    it('should show the data group in the URL', () => {
      renderAt('/group/Test%20Data%20Group');

      expect(within(detail()).getByTestId('data-group-viewer')).toHaveTextContent(
        'DataGroups: Test Data Group'
      );
      expect(screen.queryByTestId('single-class-viewer')).not.toBeInTheDocument();
    });

    it('should show the pattern in the URL', () => {
      renderAt('/pattern/currency');

      expect(within(detail()).getByTestId('common-patterns-viewer')).toHaveTextContent(
        'Patterns: currency'
      );
      expect(screen.queryByTestId('single-class-viewer')).not.toBeInTheDocument();
    });

    it.each(['/group/Nope', '/pattern/Nope'])('should show "Page not found" for %s', path => {
      renderAt(path);

      const error = document.querySelector('[data-slot="error-message"]');
      expect(error).toHaveTextContent('Page not found');
      expect(error).toHaveTextContent('Nothing in the lexicon is called “Nope”');
      expect(sidebar().getByRole('link', { name: 'BlockchainClass' })).toBeInTheDocument();
    });

    it('should pass the search term to the entry it matches', async () => {
      renderAt('/group/Test%20Data%20Group');

      fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'test' } });

      // A new query leads back to the list, whose first entry is the class
      await waitFor(() =>
        expect(screen.getByTestId('single-class-viewer')).toHaveTextContent('Search: test')
      );
      expect(screen.getByTestId('single-class-viewer')).toHaveTextContent('Class: BlockchainClass');
    });

    it('should show an entry the query does not match in full on its own route', () => {
      mockDataService.filterClassesForSearch.mockReturnValue([]);
      mockDataService.filterDataGroupsForSearch.mockReturnValue([]);
      mockDataService.getCommonPatternsForSearch.mockReturnValue([]);

      const group = renderAt('/group/Test%20Data%20Group?q=zzzz');
      expect(screen.getByTestId('data-group-viewer')).toHaveTextContent(
        'DataGroups: Test Data Group'
      );
      expect(screen.getByTestId('data-group-viewer')).toHaveTextContent('Search: none');
      // The list is empty, but the entry stays: the sidebar says so instead of an empty state
      expect(document.querySelector('[data-slot="results-info"]')).toHaveTextContent('No matches');
      expect(document.querySelector('[data-slot="empty-state"]')).not.toBeInTheDocument();
      group.unmount();

      const pattern = renderAt('/pattern/currency?q=zzzz');
      expect(screen.getByTestId('common-patterns-viewer')).toHaveTextContent('Patterns: currency');
      expect(screen.getByTestId('common-patterns-viewer')).toHaveTextContent('Search: none');
      pattern.unmount();

      // SingleClassViewer decides for itself whether the class matches
      renderAt('/class/RealEstateClass?q=zzzz');
      expect(screen.getByTestId('single-class-viewer')).toHaveTextContent('Class: RealEstateClass');
    });

    it('should pass the search term to a data group and a pattern the query matches', () => {
      const group = renderAt('/group/Test%20Data%20Group?q=test');
      expect(screen.getByTestId('data-group-viewer')).toHaveTextContent('Search: test');
      group.unmount();

      renderAt('/pattern/currency?q=test');
      expect(screen.getByTestId('common-patterns-viewer')).toHaveTextContent('Search: test');
    });

    it('should name the entry in the tab title on entry routes only', () => {
      document.title = 'Elephant Lexicon';

      const list = renderAt();
      expect(document.title).toBe('Elephant Lexicon');
      list.unmount();

      const entry = renderAt('/class/RealEstateClass');
      expect(document.title).toBe('RealEstateClass · Elephant Lexicon');
      entry.unmount();
      expect(document.title).toBe('Elephant Lexicon');
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty classes array', () => {
      mockDataService.getClassesForTag.mockReturnValue([]);
      mockDataService.filterClassesForSearch.mockReturnValue([]);

      renderAt();

      // When there are no classes, it should show "0 classes" in the results count
      expect(screen.getByText(/0 classes/)).toBeInTheDocument();
      // ... and the next section leads, so its first entry is the one shown
      expect(sidebar().queryByRole('heading', { name: 'Classes' })).not.toBeInTheDocument();
      expect(screen.getByTestId('data-group-viewer')).toHaveTextContent(
        'DataGroups: Test Data Group'
      );
    });

    it('should handle empty data groups array', () => {
      mockDataService.getDataGroupsForTag.mockReturnValue([]);
      mockDataService.filterDataGroupsForSearch.mockReturnValue([]);

      renderAt();

      // When there are no data groups, it should still show classes
      expect(screen.getByText(/classes/)).toBeInTheDocument();
      expect(sidebar().queryByRole('heading', { name: 'Data groups' })).not.toBeInTheDocument();
      expect(sidebar().getByRole('link', { name: 'BlockchainClass' })).toBeInTheDocument();
    });
  });
});
