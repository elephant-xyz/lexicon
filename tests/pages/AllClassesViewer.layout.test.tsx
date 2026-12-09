import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AllClassesViewer from '../../src/AllClassesViewer';
import dataService from '../../src/services/dataService';

vi.mock('../../src/services/dataService', () => ({
  default: {
    // Read once, when the shell's module loads
    getTags: vi.fn(() => [{ name: 'blockchain', classes: [] }]),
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

const mockDataService = dataService as any;

// Each detail component names the one entry it was given
vi.mock('../../src/SingleClassViewer', () => ({
  default: ({ className }: any) => <div data-testid="shown">class {className}</div>,
}));
vi.mock('../../src/components/DataGroupViewer', () => ({
  DataGroupViewer: ({ dataGroups }: any) => (
    <div data-testid="shown">group {dataGroups[0].label}</div>
  ),
}));
vi.mock('../../src/components/CommonPatternsViewer', () => ({
  default: ({ patterns }: any) => <div data-testid="shown">pattern {patterns[0].type}</div>,
}));

const scored = (score: number) => ({
  _searchMatches: [{ type: 'class', field: 'type', value: 'x', score }],
});

const classes = [{ type: 'property' }, { type: 'address' }];
const groups = [{ label: 'County', relationships: [] }];
const patterns = [{ type: 'currency', properties: { type: 'string', description: 'Money' } }];

const search = (term: string) =>
  fireEvent.change(document.getElementById('search-input')!, { target: { value: term } });

const sidebar = () => within(screen.getByRole('navigation', { name: 'Lexicon' }));
const sectionOrder = () =>
  sidebar()
    .getAllByRole('heading', { level: 2 })
    .map(heading => heading.textContent);
const currentEntry = () =>
  sidebar()
    .getAllByRole('link')
    .filter(link => link.hasAttribute('aria-current'))
    .map(link => link.textContent);

const renderViewer = () =>
  render(
    <MemoryRouter>
      <AllClassesViewer />
    </MemoryRouter>
  );

describe('AllClassesViewer - sidebar sections and ranking', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();

    mockDataService.getAllClasses.mockReturnValue(classes);
    mockDataService.getClassesForTag.mockReturnValue(classes);
    mockDataService.getAllDataGroups.mockReturnValue(groups);
    mockDataService.getDataGroupsForTag.mockReturnValue(groups);
    mockDataService.getAllCommonPatterns.mockReturnValue(patterns);
    mockDataService.filterClassesForSearch.mockReturnValue([]);
    mockDataService.filterDataGroupsForSearch.mockReturnValue([]);
    mockDataService.getCommonPatternsForSearch.mockReturnValue([]);
  });

  it('labels each section with a real h2, in browse order when not searching', () => {
    renderViewer();

    expect(sectionOrder()).toEqual(['Classes', 'Data groups', 'Patterns']);
    expect(screen.getByTestId('shown')).toHaveTextContent('class property');
    expect(currentEntry()).toEqual(['property']);
  });

  it('puts the section holding the best-scoring match first and shows its first entry', async () => {
    mockDataService.filterDataGroupsForSearch.mockReturnValue([{ ...groups[0], ...scored(0.9) }]);
    mockDataService.filterClassesForSearch.mockReturnValue([{ ...classes[0], ...scored(0.5) }]);
    mockDataService.getCommonPatternsForSearch.mockReturnValue([{ ...patterns[0], ...scored(1) }]);
    renderViewer();

    search('currency');

    await waitFor(() => expect(sectionOrder()).toEqual(['Patterns', 'Data groups', 'Classes']));
    expect(screen.getByTestId('shown')).toHaveTextContent('pattern currency');
    expect(currentEntry()).toEqual(['currency']);
  });

  it('lets a data group lead when it is the best match, and drops a section with no match', async () => {
    mockDataService.filterDataGroupsForSearch.mockReturnValue([{ ...groups[0], ...scored(1) }]);
    mockDataService.filterClassesForSearch.mockReturnValue([{ ...classes[0], ...scored(0.5) }]);
    renderViewer();

    search('county');

    await waitFor(() => expect(sectionOrder()).toEqual(['Data groups', 'Classes']));
    expect(screen.getByTestId('shown')).toHaveTextContent('group County');
    expect(currentEntry()).toEqual(['County']);
  });

  it('breaks a tie between equally good matches in favour of the class', async () => {
    mockDataService.filterDataGroupsForSearch.mockReturnValue([{ ...groups[0], ...scored(1) }]);
    mockDataService.filterClassesForSearch.mockReturnValue([{ ...classes[0], ...scored(1) }]);
    renderViewer();

    search('tax');

    await waitFor(() => expect(sectionOrder()).toEqual(['Classes', 'Data groups']));
    expect(screen.getByTestId('shown')).toHaveTextContent('class property');
  });
});
