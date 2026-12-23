import { describe, expect, it } from 'vitest';
import lexiconData from '../../src/data/lexicon.json';
import { LexiconData } from '../../src/types/lexicon';
import {
  matchHint,
  searchClasses,
  searchCommonPatterns,
  searchDataGroups,
  topScore,
} from '../../src/services/searchService';

const lexicon = lexiconData as unknown as LexiconData;
const blockchain = new Set(lexicon.tags.find(tag => tag.name === 'blockchain')!.classes);
const classes = lexicon.classes.filter(cls => !cls.is_deprecated && blockchain.has(cls.type));

// Mirrors how the landing page compares its three result lists
const scores = (query: string) => ({
  classes: topScore(searchClasses(classes, query)),
  groups: topScore(searchDataGroups(lexicon.data_groups, query)),
  patterns: topScore(searchCommonPatterns(lexicon.common_patterns, query)),
});

describe('cross-type ranking', () => {
  it('scores nothing as 0', () => {
    expect(topScore([])).toBe(0);
    expect(topScore([{}])).toBe(0);
  });

  it('ranks the exact class name above every data group and pattern', () => {
    for (const query of ['property', 'normalized_address']) {
      const { classes: classScore, groups, patterns } = scores(query);
      expect(searchClasses(classes, query)[0].type).toBe(query);
      expect(classScore).toBe(1);
      expect(classScore).toBeGreaterThan(groups);
      expect(classScore).toBeGreaterThan(patterns);
    }
  });

  it('ranks an exact data group or pattern name above partial class matches', () => {
    // "county" is also a class name now, so use a group no class shares a name with.
    const mortgage = scores('mortgage');
    expect(mortgage.groups).toBe(1);
    expect(mortgage.groups).toBeGreaterThan(mortgage.classes);

    const currency = scores('currency');
    expect(currency.patterns).toBe(1);
    expect(currency.patterns).toBeGreaterThan(currency.classes);
  });

  it('ranks a word that starts with the query above one that only contains it', () => {
    // "zip" is a word in normalized_address's postal code description; source_document only has "gzip"
    const zip = searchClasses(classes, 'zip').map(cls => cls.type);
    expect(zip.indexOf('normalized_address')).toBeLessThan(zip.indexOf('source_document'));

    // "ownership_estate_type" starts a word with "owner"; "homeowners_association" does not
    const owner = searchClasses(classes, 'owner').map(cls => cls.type);
    expect(owner.indexOf('property')).toBeLessThan(owner.indexOf('homeowners_association'));
  });
});

describe('matchHint', () => {
  const hintFor = (query: string, type: string) =>
    matchHint(searchClasses(classes, query).find(cls => cls.type === type)?._searchMatches);

  it('names the property, value or description the class matched through', () => {
    expect(hintFor('zip', 'normalized_address')).toBe('plus_four_postal_code (description)');
    expect(hintFor('tar.gz', 'source_document')).toBe('content_encoding: tar.gz');
    expect(hintFor('owner', 'property')).toBe('ownership_estate_type');
    expect(hintFor('parcel', 'geometry')).toBe('Description');
  });

  it('says nothing when the class name is the best match, or there are no matches', () => {
    expect(hintFor('parcel', 'parcel')).toBeUndefined();
    expect(matchHint()).toBeUndefined();
  });
});
