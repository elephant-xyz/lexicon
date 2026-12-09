import { describe, expect, it } from 'vitest';
import lexiconData from '../../src/data/lexicon.json';
import { LexiconData } from '../../src/types/lexicon';
import {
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
    for (const query of ['property', 'address']) {
      const { classes: classScore, groups, patterns } = scores(query);
      expect(searchClasses(classes, query)[0].type).toBe(query);
      expect(classScore).toBe(1);
      expect(classScore).toBeGreaterThan(groups);
      expect(classScore).toBeGreaterThan(patterns);
    }
  });

  it('ranks an exact data group or pattern name above partial class matches', () => {
    const county = scores('county');
    expect(county.groups).toBe(1);
    expect(county.groups).toBeGreaterThan(county.classes);

    const currency = scores('currency');
    expect(currency.patterns).toBe(1);
    expect(currency.patterns).toBeGreaterThan(currency.classes);
  });
});
