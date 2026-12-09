import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LexiconClassViewer from '../../src/components/LexiconClassViewer';
import { DataGroupViewer } from '../../src/components/DataGroupViewer';
import CommonPatternsViewer from '../../src/components/CommonPatternsViewer';
import { mockLexiconClass } from '../mockData';
import { DataGroup, LexiconClass, SearchMatch } from '../../src/types/lexicon';

vi.mock('../../src/services/schemaService', () => ({
  schemaService: {
    getManifest: vi.fn().mockResolvedValue({}),
    getIPFSUrl: (cid: string) => `https://ipfs.filebase.io/ipfs/${cid}`,
  },
  extractHTTPRequestRules: () => ({}),
}));

const nameMatch = (value: string): SearchMatch[] => [
  { type: 'class', field: 'type', value, score: 1 },
];

const cls = (type: string): LexiconClass => ({
  ...mockLexiconClass,
  type,
  description: `About ${type}`,
  _searchMatches: nameMatch(type),
});

const group = (label: string): DataGroup => ({
  label,
  relationships: [
    { type: 'relationship', from: 'property', to: 'address', relationship_type: 'has_address' },
    { type: 'relationship', from: 'property', to: 'tax', relationship_type: 'has_tax' },
  ],
  _searchMatches: nameMatch(label),
});

const pattern = (type: string) => ({
  type,
  properties: { type: 'string', description: `About ${type}` },
});

const renderAt = (path: string, element: React.ReactElement) =>
  render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>);

const toggleStates = () =>
  screen
    .getAllByRole('button', { name: /^(Expand|Collapse) / })
    .map(button => `${button.getAttribute('aria-label')}: ${button.getAttribute('aria-expanded')}`);

describe('card header', () => {
  it('puts the class name in an h3 that links to the class page, with a summary and counts for screen readers', () => {
    renderAt('/', <LexiconClassViewer classes={[cls('property')]} />);

    const heading = screen.getByRole('heading', { level: 3, name: 'property' });
    expect(heading.querySelector('a')).toHaveAttribute('href', '/class/property');

    const header = heading.closest('[data-slot="item-header"]')!;
    expect(header).toHaveTextContent('About property');
    const meta = header.querySelector('[data-slot="item-meta"]');
    expect(meta).toHaveTextContent('3 properties, 2 relationships');
    expect(meta).toHaveClass('sr-only');
  });

  it('titles an always-open entry with an h2 that is not a link and has no toggle', () => {
    renderAt('/', <LexiconClassViewer classes={[cls('property')]} expandByDefault />);

    const heading = screen.getByRole('heading', { level: 2, name: 'property' });
    expect(heading.querySelector('a')).toBeNull();
    expect(screen.queryByRole('heading', { level: 3, name: 'property' })).not.toBeInTheDocument();
    expect(document.querySelector('[data-slot="item-toggle"]')).toBeNull();
    // The summary is in the open body only, not repeated in the header
    expect(screen.getAllByText('About property')).toHaveLength(1);
    expect(
      heading.closest('[data-slot="item-header"]')!.querySelector('[data-slot="item-meta"]')
    ).toHaveClass('sr-only');
  });

  it('toggles through a named button that reports its state and the body it controls', () => {
    renderAt('/', <LexiconClassViewer classes={[cls('property')]} />);

    const expand = screen.getByRole('button', { name: 'Expand property' });
    expect(expand).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(expand);

    const collapse = screen.getByRole('button', { name: 'Collapse property' });
    expect(collapse).toHaveAttribute('aria-expanded', 'true');
    const body = document.getElementById(collapse.getAttribute('aria-controls')!);
    expect(body).toHaveAttribute('data-slot', 'item-body');
    // The summary moves into the body once expanded instead of showing twice
    expect(screen.getAllByText('About property')).toHaveLength(1);
  });

  it('gives data groups and patterns the same header without a link', () => {
    renderAt(
      '/',
      <>
        <DataGroupViewer dataGroups={[group('County')]} />
        <CommonPatternsViewer patterns={[pattern('currency')]} />
      </>
    );

    const county = screen.getByRole('heading', { level: 3, name: 'County' });
    expect(county.querySelector('a')).toBeNull();
    expect(
      county.closest('[data-slot="item-header"]')!.querySelector('[data-slot="item-meta"]')
    ).toHaveTextContent('3 classes, 2 relationships');
    expect(screen.getByRole('heading', { level: 3, name: 'currency' })).toBeInTheDocument();
    expect(toggleStates()).toEqual(['Expand County: false', 'Expand currency: false']);
  });
});

describe('search auto-expand', () => {
  it('expands only the top class', () => {
    renderAt(
      '/',
      <LexiconClassViewer classes={[cls('property'), cls('address')]} searchTerm="x" />
    );

    expect(toggleStates()).toEqual(['Collapse property: true', 'Expand address: false']);
  });

  it('expands no class when another section holds the top hit', () => {
    renderAt(
      '/',
      <LexiconClassViewer
        classes={[cls('property'), cls('address')]}
        searchTerm="x"
        expandTopHit={false}
      />
    );

    expect(toggleStates()).toEqual(['Expand property: false', 'Expand address: false']);
  });

  it('expands only the top data group and only the top pattern', () => {
    renderAt(
      '/',
      <>
        <DataGroupViewer dataGroups={[group('County'), group('Seed')]} searchTerm="x" />
        <CommonPatternsViewer patterns={[pattern('currency'), pattern('date')]} searchTerm="x" />
      </>
    );

    expect(toggleStates()).toEqual([
      'Collapse County: true',
      'Expand Seed: false',
      'Collapse currency: true',
      'Expand date: false',
    ]);
  });

  it('still lets the user expand any other result', () => {
    renderAt(
      '/',
      <LexiconClassViewer classes={[cls('property'), cls('address')]} searchTerm="x" />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Expand address' }));

    expect(toggleStates()).toEqual(['Collapse property: true', 'Collapse address: true']);
  });
});
