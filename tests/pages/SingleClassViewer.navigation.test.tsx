import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../../src/App';
import SingleClassViewer from '../../src/SingleClassViewer';
import { DataGroupViewer } from '../../src/components/DataGroupViewer';
import dataService from '../../src/services/dataService';
import type { ClassRelationship } from '../../src/types/lexicon';

// Real lexicon data and real components: this is the class page as a user meets it
vi.mock('../../src/services/schemaService', () => ({
  schemaService: {
    getManifest: vi.fn().mockResolvedValue({}),
    getIPFSUrl: (cid: string) => `https://ipfs.filebase.io/ipfs/${cid}`,
  },
  extractHTTPRequestRules: () => ({}),
}));

const BASE_TITLE = 'Elephant Lexicon - Blockchain Schema Explorer';

/** The whole app at a URL: for what belongs to the route (tab title, hash, moving between entries). */
const renderApp = (entry: string) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <App />
    </MemoryRouter>
  );

/** The class as the shell's detail pane renders it. */
const renderClass = (className: string, { search = '', searchTerm = '' } = {}) =>
  render(
    <MemoryRouter initialEntries={[`/class/${className}${search}`]}>
      <SingleClassViewer className={className} searchTerm={searchTerm} />
    </MemoryRouter>
  );

const slot = (name: string) => document.querySelector(`[data-slot="${name}"]`) as HTMLElement;
const main = () => within(screen.getByRole('main'));
const edge = (edges: ClassRelationship[], name: string, other: string) =>
  edges.find(e => e.name === name && e.other === other);

beforeEach(() => {
  vi.clearAllMocks();
  document.title = BASE_TITLE;
  HTMLElement.prototype.scrollIntoView = vi.fn(); // not implemented in jsdom
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Class page navigation', () => {
  it('names the class in the document title and restores the title on leaving', () => {
    const { unmount } = renderApp('/class/property');
    expect(document.title).toBe('property · Elephant Lexicon');

    unmount();
    expect(document.title).toBe(BASE_TITLE);
  });

  it('keeps the class expanded with no collapse control, its name a heading that is not a link', () => {
    renderClass('property');

    expect(screen.getByText('Properties:')).toBeInTheDocument();
    expect(slot('item-toggle')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /collapse property/i })).not.toBeInTheDocument();

    const name = screen.getByRole('heading', { level: 2, name: 'property' });
    expect(name.closest('a')).toBeNull();
    expect(within(name).queryByRole('link')).not.toBeInTheDocument();
  });

  it('keeps the properties when the search matches only a relationship, and marks it in the list', () => {
    renderApp('/class/mortgage_rate_tracking?q=has_person&tag=all');

    expect(document.querySelectorAll('main [data-slot="property-name"]')).toHaveLength(
      Object.keys(dataService.getClassByName('mortgage_rate_tracking')!.properties).length
    );
    expect(slot('outbound-relationships').querySelector('mark')).toHaveTextContent('has_person');
  });

  it('lists a name defined in two containers once, and shows every definition on its page', () => {
    renderApp('/class/ticket?tag=all');

    const links = within(screen.getByRole('navigation', { name: 'Lexicon' }))
      .getAllByRole('link')
      .filter(link => link.getAttribute('href') === '/class/ticket?tag=all');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('aria-current', 'page');

    expect(main().getAllByRole('heading', { level: 2, name: 'ticket' })).toHaveLength(2);
    // Told apart by the container each one is defined in
    expect(main().getByText('ticket', { selector: '[data-slot="badge"]' })).toBeInTheDocument();
    expect(main().getByText('tickets', { selector: '[data-slot="badge"]' })).toBeInTheDocument();
    // Property anchors belong to the first definition, so no id is on the page twice
    const ids = [...document.querySelectorAll('[id]')].map(el => el.id);
    expect(ids).toContain('ticket-actual_behavior');
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('lists the relationships out of and into the class, each row linking the other class', () => {
    renderClass('property', { search: '?tag=all' });
    const { outbound, inbound } = dataService.getClassRelationships('property');

    const outboundList = within(slot('outbound-relationships'));
    expect(outboundList.getAllByRole('listitem')).toHaveLength(outbound.length);
    expect(within(slot('inbound-relationships')).getAllByRole('listitem')).toHaveLength(
      inbound.length
    );
    // The class's own "Relationships:" section is replaced by the two lists
    expect(screen.queryByText('Relationships:')).not.toBeInTheDocument();
    expect(slot('targets-list')).not.toBeInTheDocument();

    // A relationship several data groups define: one row, a link per group
    const file = outboundList
      .getByText('property_has_file', { selector: '[data-slot="relationship-name"] *' })
      .closest('li')!;
    expect(within(file).getByRole('link', { name: 'file' })).toHaveAttribute(
      'href',
      '/class/file?tag=all'
    );
    const groups = edge(outbound, 'property_has_file', 'file')!.groups;
    expect(
      within(file)
        .getAllByRole('link')
        .slice(1)
        .map(link => link.getAttribute('href'))
    ).toEqual(groups.map(group => `/group/${encodeURIComponent(group)}?tag=all`));

    // A relationship of the class itself: no data group, and its comment under the row
    const management = outboundList
      .getByText('has_property_management', { selector: '[data-slot="relationship-name"] *' })
      .closest('li')!;
    expect(within(management).getAllByRole('link')).toHaveLength(1);
    expect(management).toHaveTextContent(
      edge(outbound, 'has_property_management', 'company')!.comment!
    );

    expect(
      within(slot('inbound-relationships')).getByRole('link', { name: 'property_seed' })
    ).toHaveAttribute('href', '/class/property_seed?tag=all');
  });

  it('follows a relationship row to the other class rather than copying its name', () => {
    renderApp('/class/property');

    fireEvent.click(
      within(slot('outbound-relationships')).getAllByRole('link', { name: 'company' })[0]
    );

    expect(document.title).toBe('company · Elephant Lexicon');
    expect(main().getByRole('heading', { level: 2 })).toHaveTextContent(/^company$/);
    expect(slot('outbound-relationships').querySelector('button')).not.toBeInTheDocument();
    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  });

  it('scrolls to and marks the property named in the URL hash, for a moment', () => {
    vi.useFakeTimers();
    const property = Object.keys(dataService.getClassByName('property')!.properties)[0];
    renderApp(`/class/property#property-${property}`);

    const row = document.getElementById(`property-${property}`)!;
    expect(row).toHaveClass('anchor-target');
    expect(vi.mocked(HTMLElement.prototype.scrollIntoView).mock.contexts).toContain(row);
    expect(window.scrollTo).not.toHaveBeenCalled(); // the shell leaves the scroll to the anchor
    expect(within(row).getByRole('link', { name: `Link to ${property}` })).toHaveAttribute(
      'href',
      `/class/property#property-${property}`
    );

    vi.advanceTimersByTime(2500);
    expect(row).not.toHaveClass('anchor-target');
  });

  it('shows a class the search matches with its matches, and any other class in full', () => {
    const properties = dataService.getClassByName('property')!;
    const active = Object.keys(properties.properties).filter(
      name => properties.deprecated_properties?.[name] !== true
    );

    const matched = renderClass('property', { searchTerm: 'zoning' });
    expect(screen.getByText('Showing matching fields only')).toBeInTheDocument();
    expect(slot('property-name').querySelector('mark')).toHaveTextContent('zoning');
    expect(document.querySelectorAll('[data-slot="property-name"]').length).toBeLessThan(
      active.length
    );
    matched.unmount();

    renderClass('property', { searchTerm: 'zzzzqqqq' });
    expect(screen.queryByText('Showing matching fields only')).not.toBeInTheDocument();
    expect(document.querySelector('mark')).not.toBeInTheDocument();
    expect(document.querySelectorAll('[data-slot="property-name"]')).toHaveLength(active.length);
  });

  it('suggests up to three near matches when the class does not exist', () => {
    renderClass('adress', { search: '?q=adress' });

    expect(within(slot('error-message')).getByText('Class Not Found')).toBeInTheDocument();

    const suggestions = within(slot('class-suggestions'));
    const links = suggestions.getAllByRole('link');
    expect(links.length).toBeGreaterThan(0);
    expect(links.length).toBeLessThanOrEqual(3);
    expect(suggestions.getByRole('link', { name: 'address' })).toHaveAttribute(
      'href',
      '/class/address?q=adress'
    );
  });

  it('offers no suggestions when nothing is close', () => {
    renderClass('zzzzqqqq');

    expect(screen.getByText('Class Not Found')).toBeInTheDocument();
    expect(slot('class-suggestions')).not.toBeInTheDocument();
  });
});

describe('dataService.getClassRelationships', () => {
  it('returns both directions, names each data group once and leaves deprecated relationships out', () => {
    const { outbound, inbound } = dataService.getClassRelationships('property');
    const dataGroups = dataService.getAllDataGroups();

    // Outbound: the class's own relationships (no data group, with the comment)...
    expect(edge(outbound, 'has_property_management', 'company')).toEqual({
      name: 'has_property_management',
      other: 'company',
      groups: [],
      comment:
        dataService.getClassByName('property')!.relationships!.has_property_management.comment,
    });
    // ...and the data groups' edges: one edge per relationship and class, naming every group
    const definingGroups = dataGroups
      .filter(group =>
        group.relationships.some(
          rel =>
            rel.relationship_type === 'property_has_file' &&
            rel.from === 'property' &&
            rel.to === 'file'
        )
      )
      .map(group => group.label);
    expect(definingGroups.length).toBeGreaterThan(1);
    expect(outbound.filter(e => e.name === 'property_has_file' && e.other === 'file')).toEqual([
      { name: 'property_has_file', other: 'file', groups: definingGroups },
    ]);
    for (const e of [...outbound, ...inbound]) {
      expect(new Set(e.groups).size, `${e.name} ${e.other}`).toBe(e.groups.length);
    }

    // Inbound: from another class's relationships, and from a data group
    expect(edge(inbound, 'has_property', 'property_seed')?.groups).toEqual([]);
    expect(
      edge(inbound, 'listing_observation_has_property', 'listing_observation')?.groups
    ).toEqual(['Sale Availability']);
    expect(outbound.concat(inbound).every(e => e.other !== 'property')).toBe(true);

    // County still carries person_has_property, but as a deprecated relationship
    const county = dataGroups.find(group => group.label === 'County')!;
    expect(county.deprecated_relationships).toContain('person_has_property');
    expect(
      county.relationships.some(
        rel => rel.relationship_type === 'person_has_property' && rel.to === 'property'
      )
    ).toBe(true);
    expect(inbound.map(e => e.name)).not.toContain('person_has_property');
    expect(inbound.map(e => e.other)).not.toContain('person');
  });
});

describe('Property format', () => {
  it('links to the Common Pattern it names, keeping the query', () => {
    renderClass('tax_exemption', { search: '?q=tax&tag=all' });

    const row = document.getElementById('tax_exemption-exemption_value')!;
    expect(within(row).getByRole('link', { name: 'currency' })).toHaveAttribute(
      'href',
      '/pattern/currency?q=tax&tag=all'
    );
    expect(within(row).queryByRole('button', { name: 'currency' })).not.toBeInTheDocument();
  });

  it('finds the pattern of a format spelled with a dash', () => {
    renderClass('document');

    expect(
      within(document.getElementById('document-document_url')!).getByRole('link', {
        name: 'ipfs-uri',
      })
    ).toHaveAttribute('href', '/pattern/ipfs_uri');
  });

  it('is plain text when no Common Pattern has its name', () => {
    renderClass('tax_exemption');

    const format = within(document.getElementById('tax_exemption-tax_rate')!).getByText(
      'percentage'
    );
    expect(format.closest('a, button')).toBeNull();
  });

  it('leads to the pattern page', () => {
    renderApp('/class/sales_history');

    fireEvent.click(main().getAllByRole('link', { name: 'date' })[0]);

    expect(document.title).toBe('date · Elephant Lexicon');
    expect(main().getByRole('heading', { level: 2 })).toHaveTextContent(/^date$/);
  });
});

describe('Data group relationships', () => {
  const group = {
    label: 'County',
    relationships: [
      { type: 'relationship', from: 'property', to: 'address', relationship_type: 'x' },
      { type: 'relationship', from: 'property', to: 'not_a_class', relationship_type: 'y' },
    ],
  };

  it('links class names to their pages, and leaves unknown names as text', () => {
    render(
      <MemoryRouter initialEntries={['/group/County?q=county']}>
        <DataGroupViewer group={group} />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'address' })).toHaveAttribute(
      'href',
      '/class/address?q=county'
    );
    expect(screen.getAllByRole('link', { name: 'property' })).toHaveLength(2);
    expect(screen.getByText('not_a_class').closest('a')).toBeNull();
  });
});
