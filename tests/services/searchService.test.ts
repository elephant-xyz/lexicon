import { describe, it, expect } from 'vitest';
import lexiconJson from '../../src/data/lexicon.json';
import {
  getHighlightRanges,
  searchClasses,
  searchCommonPatterns,
  searchDataGroups,
} from '../../src/services/searchService';
import { DataGroup, LexiconClass, LexiconData } from '../../src/types/lexicon';

const lexicon = lexiconJson as unknown as LexiconData;
const blockchainTag = lexicon.tags.find(t => t.name === 'blockchain')!;
const blockchainClasses = lexicon.classes
  .filter(cls => !cls.is_deprecated && blockchainTag.classes.includes(cls.type))
  .sort((a, b) => a.type.localeCompare(b.type));

describe('searchService on real lexicon data', () => {
  it('ranks exact class name matches #1 ahead of description/property mentions', () => {
    const parcelResults = searchClasses(blockchainClasses, 'parcel');
    expect(parcelResults[0]?.type).toBe('parcel');

    const taxResults = searchClasses(blockchainClasses, 'tax');
    expect(taxResults[0]?.type).toBe('tax');

    const lotResults = searchClasses(blockchainClasses, 'lot');
    expect(lotResults[0]?.type).toBe('lot');
  });

  it('normalizes spaces, underscores, and camelCase for multi-word queries', () => {
    const salesHistory = searchClasses(blockchainClasses, 'sales history');
    expect(salesHistory[0]?.type).toBe('sales_history');

    const camelSalesHistory = searchClasses(blockchainClasses, 'salesHistory');
    expect(camelSalesHistory[0]?.type).toBe('sales_history');

    const roofMaterial = searchClasses(blockchainClasses, 'roof material');
    expect(roofMaterial.length).toBeGreaterThan(0);
    expect(
      roofMaterial.some(cls =>
        cls._searchMatches?.some(m => m.type === 'property' && m.value.includes('roof_material'))
      )
    ).toBe(true);

    const camelRoofMaterial = searchClasses(blockchainClasses, 'roofMaterial');
    expect(camelRoofMaterial.length).toBeGreaterThan(0);

    const acronymHttp = searchClasses(blockchainClasses, 'HTTPRequest');
    expect(acronymHttp[0]?.type).toBe('source_http_request');
  });

  it('keeps short camelCase inputs intact instead of dropping 1-char tokens', () => {
    const idLower = searchClasses(blockchainClasses, 'id');
    const idCamel = searchClasses(blockchainClasses, 'iD');
    expect(idCamel.map(c => c.type)).toEqual(idLower.map(c => c.type));

    const isaLower = searchClasses(blockchainClasses, 'isa');
    const isaCamel = searchClasses(blockchainClasses, 'isA');
    expect(isaCamel.map(c => c.type)).toEqual(isaLower.map(c => c.type));

    // Plural acronyms like URLs should not split into ["ur", "ls"]
    expect(searchClasses(blockchainClasses, 'URLs')).toEqual(
      searchClasses(blockchainClasses, 'urls')
    );
  });

  it('supports cross-field multi-word queries like "sales price"', () => {
    const results = searchClasses(blockchainClasses, 'sales price');
    expect(results.some(cls => cls.type === 'sales_history')).toBe(true);
  });

  it('does not pollute results with unrelated US county enum false positives', () => {
    // "loan" previously fuzzy-matched county_name="Logan" in normalized_address
    const loanResults = searchClasses(blockchainClasses, 'loan');
    expect(loanResults[0]?.type).toBe('loan');
    expect(loanResults.some(cls => cls.type === 'normalized_address')).toBe(false);
    expect(loanResults.some(cls => cls.type === 'unnormalized_address')).toBe(false);

    // "owner" previously put address #1 because of county_name="Towner"
    const ownerResults = searchClasses(blockchainClasses, 'owner');
    expect(ownerResults[0]?.type).not.toBe('normalized_address');
    expect(ownerResults.some(cls => cls.type === 'normalized_address')).toBe(false);
  });

  it('still finds real county names by word prefix when searched directly', () => {
    const miamiResults = searchClasses(blockchainClasses, 'Miami');
    expect(miamiResults.some(cls => cls.type === 'normalized_address')).toBe(true);
  });

  it('handles genuine typos on identifiers with token-level fuzzy matching', () => {
    const parclResults = searchClasses(blockchainClasses, 'parcl');
    expect(parclResults[0]?.type).toBe('parcel');

    const adressResults = searchClasses(blockchainClasses, 'adress');
    expect(adressResults[0]?.type).toMatch(/normalized_address/);
  });

  it('supports 2-character queries and ignores 1-character or short-token noise queries', () => {
    expect(searchClasses(blockchainClasses, 'a')).toEqual([]);
    expect(searchClasses(blockchainClasses, '   ')).toEqual([]);
    expect(searchClasses(blockchainClasses, 'a_')).toEqual([]);
    expect(searchClasses(blockchainClasses, 'a b')).toEqual([]);

    const twoChar = searchClasses(blockchainClasses, 'id');
    expect(twoChar.length).toBeGreaterThan(0);
  });

  it('searches nested object properties such as source_http_request fields', () => {
    const mockWithNested: LexiconClass = {
      type: 'custom_class',
      container_name: 'custom',
      is_deprecated: false,
      deprecated_properties: {},
      properties: {
        source_http_request: {
          type: 'object',
          comment: 'HTTP metadata',
          properties: {
            multiValueQueryString: {
              type: 'object',
              comment: 'Repeated query parameters',
            },
          },
        },
      },
    };

    const results = searchClasses([mockWithNested], 'multiValueQueryString');
    expect(results).toHaveLength(1);
    expect(results[0]._searchMatches?.some(m => m.field === 'nested')).toBe(true);
  });

  it('searches data group relationship_type as well as labels and endpoints', () => {
    const groups: DataGroup[] = [
      {
        label: 'County',
        relationships: [
          {
            type: 'relationship',
            from: 'property',
            to: 'sales_history',
            relationship_type: 'property_has_sales_history',
          },
        ],
      },
    ];

    const byRelType = searchDataGroups(groups, 'has sales history');
    expect(byRelType).toHaveLength(1);
    expect(byRelType[0]._searchMatches?.some(m => m.field === 'name')).toBe(true);
  });

  it('searches common patterns with tokenization and ranks by field relevance', () => {
    const patterns = searchCommonPatterns(lexicon.common_patterns || [], 'ipfs uri');
    expect(patterns[0]?.type).toBe('ipfs_uri');
  });

  it('computes non-overlapping highlight ranges for all token occurrences', () => {
    expect(getHighlightRanges('roof_material_for_roof', 'roof material')).toEqual([
      [0, 4],
      [5, 13],
      [18, 22],
    ]);
  });
});
