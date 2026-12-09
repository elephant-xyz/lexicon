import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SingleClassViewer from '../../src/SingleClassViewer';

// Mock the dataService
vi.mock('../../src/services/dataService', () => ({
  default: {
    getClassByName: vi.fn(),
    filterClassesForSearch: vi.fn(),
    getClassRelationships: vi.fn(),
    suggestClassNames: vi.fn(),
  },
}));

// Get the mocked dataService
import dataService from '../../src/services/dataService';
const mockDataService = dataService as any;

// Mock components
vi.mock('../../src/components/LexiconClassViewer', () => ({
  default: ({ classes, searchTerm, expandByDefault }: any) => (
    <div data-testid="lexicon-class-viewer">
      <div>Classes: {classes.length}</div>
      <div>Search: {searchTerm || 'none'}</div>
      <div>Expanded: {expandByDefault ? 'true' : 'false'}</div>
      {classes.map((cls: any, index: number) => (
        <div key={index}>
          {cls.type} (matches: {cls._searchMatches?.length ?? 0})
        </div>
      ))}
    </div>
  ),
}));

const mockClass = {
  type: 'TestClass',
  container_name: 'test.container',
  is_deprecated: false,
  deprecated_properties: [],
  properties: {
    testProperty: {
      type: 'string',
      comment: 'A test property',
    },
  },
  relationships: {},
};

// The classes ClassLink can resolve; any other name renders as plain text
const knownClasses: Record<string, unknown> = {
  TestClass: mockClass,
  Owner: { type: 'Owner' },
  Parcel: { type: 'Parcel' },
  Seed: { type: 'Seed' },
};

const outbound = [
  {
    name: 'has_owner',
    other: 'Owner',
    groups: ['County', 'HOA '],
    comment: 'Who owns the thing.',
  },
  { name: 'has_parcel', other: 'Parcel', groups: [] },
];
const inbound = [{ name: 'seed_has_test', other: 'Seed', groups: ['Seed'] }];

const renderViewer = (
  props: { className?: string; searchTerm?: string } = {},
  entry = '/class/TestClass'
) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <SingleClassViewer className="TestClass" {...props} />
    </MemoryRouter>
  );

const list = (slot: string) => document.querySelector(`[data-slot="${slot}"]`) as HTMLElement;

describe('SingleClassViewer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    HTMLElement.prototype.scrollIntoView = vi.fn(); // not implemented in jsdom

    mockDataService.getClassByName.mockImplementation((name: string) => knownClasses[name]);
    mockDataService.filterClassesForSearch.mockReturnValue([]);
    mockDataService.getClassRelationships.mockReturnValue({ outbound: [], inbound: [] });
    mockDataService.suggestClassNames.mockReturnValue([]);
  });

  describe('Class Found Scenarios', () => {
    it('should render class viewer when class is found', () => {
      renderViewer();

      expect(screen.getByTestId('lexicon-class-viewer')).toHaveTextContent('TestClass');
      expect(document.querySelector('[data-slot="error-message"]')).not.toBeInTheDocument();
    });

    it('should look the class up by the className prop', () => {
      renderViewer({ className: 'Owner' });

      expect(mockDataService.getClassByName).toHaveBeenCalledWith('Owner');
      expect(mockDataService.getClassRelationships).toHaveBeenCalledWith('Owner');
      expect(screen.getByTestId('lexicon-class-viewer')).toHaveTextContent('Owner');
    });

    it('should pass correct props to LexiconClassViewer', () => {
      renderViewer();

      const lexiconViewer = screen.getByTestId('lexicon-class-viewer');
      expect(lexiconViewer).toHaveTextContent('Classes: 1');
      expect(lexiconViewer).toHaveTextContent('Search: none');
      expect(lexiconViewer).toHaveTextContent('Expanded: true');
    });
  });

  describe('Search term', () => {
    it('should not run the search without a search term', () => {
      renderViewer();

      expect(mockDataService.filterClassesForSearch).not.toHaveBeenCalled();
    });

    it('should show a class the search matches with its matches', () => {
      const matched = { ...mockClass, _searchMatches: [{ type: 'property', value: 'x' }] };
      mockDataService.filterClassesForSearch.mockReturnValue([matched]);

      renderViewer({ searchTerm: 'test' });

      expect(mockDataService.filterClassesForSearch).toHaveBeenCalledWith([mockClass], 'test');
      const lexiconViewer = screen.getByTestId('lexicon-class-viewer');
      expect(lexiconViewer).toHaveTextContent('Search: test');
      expect(lexiconViewer).toHaveTextContent('TestClass (matches: 1)');
    });

    it('should show a class the search does not match in full, without the search term', () => {
      renderViewer({ searchTerm: 'nomatch' });

      expect(mockDataService.filterClassesForSearch).toHaveBeenCalledWith([mockClass], 'nomatch');
      const lexiconViewer = screen.getByTestId('lexicon-class-viewer');
      expect(lexiconViewer).toHaveTextContent('Classes: 1');
      expect(lexiconViewer).toHaveTextContent('Search: none');
      expect(lexiconViewer).toHaveTextContent('TestClass (matches: 0)');
    });
  });

  describe('Relationship lists', () => {
    beforeEach(() => {
      mockDataService.getClassRelationships.mockReturnValue({ outbound, inbound });
    });

    it('should list each outbound relationship: class, name, data groups and comment', () => {
      renderViewer({}, '/class/TestClass?q=own&tag=all');

      expect(
        screen.getByRole('region', { name: 'Outbound relationships' }).querySelector('ul')
      ).toBe(list('outbound-relationships'));
      const [owner, parcel] = within(list('outbound-relationships')).getAllByRole('listitem');

      expect(within(owner).getByRole('link', { name: 'Owner' })).toHaveAttribute(
        'href',
        '/class/Owner?q=own&tag=all'
      );
      expect(owner.querySelector('[data-slot="relationship-name"]')).toHaveTextContent(
        /^has_owner$/
      );
      expect(within(owner).getByRole('link', { name: 'County' })).toHaveAttribute(
        'href',
        '/group/County?q=own&tag=all'
      );
      // A label with a stray space is trimmed, in the text and in the route
      expect(within(owner).getByRole('link', { name: 'HOA' })).toHaveAttribute(
        'href',
        '/group/HOA?q=own&tag=all'
      );
      expect(within(owner).getByText('Who owns the thing.')).toBeInTheDocument();

      // An edge from the class's own relationships: no data groups, no comment
      expect(within(parcel).getAllByRole('link')).toHaveLength(1);
      expect(within(parcel).getByRole('link', { name: 'Parcel' })).toHaveAttribute(
        'href',
        '/class/Parcel?q=own&tag=all'
      );
      expect(parcel.querySelector('[data-slot="relationship-name"]')).toHaveTextContent(
        /^has_parcel$/
      );
      expect(parcel.querySelector('p')).not.toBeInTheDocument();
    });

    it('should list each inbound relationship with the class it comes from', () => {
      renderViewer();

      const rows = within(list('inbound-relationships')).getAllByRole('listitem');
      expect(rows).toHaveLength(1);
      expect(rows[0].querySelector('[data-slot="relationship-name"]')).toHaveTextContent(
        /^seed_has_test$/
      );
      // The data group is named like the class: the first link is the class, the second the group
      expect(
        within(rows[0])
          .getAllByRole('link', { name: 'Seed' })
          .map(link => link.getAttribute('href'))
      ).toEqual(['/class/Seed', '/group/Seed']);
    });

    it('should scroll to a list from its "On this page" button', () => {
      renderViewer();
      const scrollIntoView = vi.mocked(HTMLElement.prototype.scrollIntoView);
      const onThisPage = within(screen.getByRole('navigation', { name: 'On this page' }));

      fireEvent.click(onThisPage.getByRole('button', { name: 'Inbound relationships' }));
      expect(scrollIntoView.mock.contexts).toEqual([
        document.getElementById('inbound-relationships'),
      ]);

      fireEvent.click(onThisPage.getByRole('button', { name: 'Outbound relationships' }));
      expect(scrollIntoView.mock.contexts[1]).toBe(
        document.getElementById('outbound-relationships')
      );
      expect(document.getElementById('outbound-relationships')).toContainElement(
        list('outbound-relationships')
      );
    });

    it('should render neither a list without edges nor its button', () => {
      mockDataService.getClassRelationships.mockReturnValue({ outbound: [], inbound });

      renderViewer();

      expect(document.getElementById('outbound-relationships')).not.toBeInTheDocument();
      expect(screen.queryByText('Outbound relationships')).not.toBeInTheDocument();
      expect(list('inbound-relationships')).toBeInTheDocument();
      expect(
        within(screen.getByRole('navigation', { name: 'On this page' })).getAllByRole('button')
      ).toHaveLength(1);
    });

    it('should render no "On this page" navigation for a class without relationships', () => {
      mockDataService.getClassRelationships.mockReturnValue({ outbound: [], inbound: [] });

      renderViewer();

      expect(screen.queryByRole('navigation', { name: 'On this page' })).not.toBeInTheDocument();
      expect(screen.queryByText(/relationships$/)).not.toBeInTheDocument();
      expect(screen.getByTestId('lexicon-class-viewer')).toBeInTheDocument();
    });
  });

  describe('Class Not Found Scenarios', () => {
    it('should show error message when class is not found', () => {
      renderViewer({ className: 'NonExistentClass' });

      const error = document.querySelector('[data-slot="error-message"]') as HTMLElement;
      expect(within(error).getByRole('heading', { name: 'Class Not Found' })).toBeInTheDocument();
      expect(error).toHaveTextContent('“NonExistentClass” could not be found');
      expect(screen.queryByTestId('lexicon-class-viewer')).not.toBeInTheDocument();
      expect(mockDataService.getClassRelationships).not.toHaveBeenCalled();
    });

    it('should suggest near matches as links to their classes', () => {
      mockDataService.suggestClassNames.mockReturnValue(['Owner', 'Parcel', 'Seed']);

      renderViewer({ className: 'Ownr' }, '/class/Ownr?q=ownr');

      expect(mockDataService.suggestClassNames).toHaveBeenCalledWith('Ownr');
      const suggestions = document.querySelector('[data-slot="class-suggestions"]') as HTMLElement;
      expect(suggestions).toHaveTextContent('Did you mean Owner, Parcel or Seed?');
      expect(
        within(suggestions)
          .getAllByRole('link')
          .map(link => link.getAttribute('href'))
      ).toEqual(['/class/Owner?q=ownr', '/class/Parcel?q=ownr', '/class/Seed?q=ownr']);
    });

    it('should offer no suggestions when nothing is close', () => {
      renderViewer({ className: 'NonExistentClass' });

      expect(document.querySelector('[data-slot="class-suggestions"]')).not.toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it('should handle empty className parameter', () => {
      renderViewer({ className: '' });

      expect(screen.getByText('Class Not Found')).toBeInTheDocument();
    });
  });
});
