import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DataGroupViewer } from '../../src/components/DataGroupViewer';
import { DataGroup } from '../../src/types/lexicon';

vi.mock('../../src/services/schemaService', () => ({
  schemaService: {
    getManifest: vi.fn().mockResolvedValue({}),
    getIPFSUrl: (cid: string) => `https://ipfs.filebase.io/ipfs/${cid}`,
  },
}));

const sampleGroup: DataGroup = {
  label: 'County',
  relationships: [
    {
      type: 'relationship',
      from: 'property',
      to: 'address',
      relationship_type: 'property_has_address',
    },
    {
      type: 'relationship',
      from: 'property',
      to: 'tax',
      relationship_type: 'property_has_tax',
    },
  ],
  _searchMatches: [
    {
      type: 'relationship',
      field: 'to',
      value: 'property_to_tax',
      matchedTarget: 'tax',
      score: 0.5,
    },
  ],
};

describe('DataGroupViewer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('filters relationships inline when searching and does not render raw Search Matches list', () => {
    const { container } = render(
      <MemoryRouter>
        <DataGroupViewer dataGroups={[sampleGroup]} searchTerm="tax" />
      </MemoryRouter>
    );

    expect(screen.getByText('Found in 1 relationship')).toBeInTheDocument();
    const relLabels = Array.from(
      container.querySelectorAll('.relationships-list .method-list-item-label-name')
    ).map(el => el.textContent);
    expect(relLabels).toEqual(['property_has_tax']);
    expect(container.querySelector('.relationships-list mark')?.textContent).toBe('tax');
    expect(screen.queryByText('Search Matches:')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show all 2 relationships' }));
    expect(screen.getByText('property_has_address')).toBeInTheDocument();
  });
});
