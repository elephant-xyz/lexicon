import {
  CommonPattern,
  DataGroup,
  LexiconClass,
  LexiconProperty,
  SearchMatch,
} from '../types/lexicon';

export const MIN_SEARCH_LENGTH = 2;

const HUGE_ENUM_THRESHOLD = 250;
const LARGE_ENUM_THRESHOLD = 50;

interface ParsedQuery {
  raw: string;
  normalized: string;
  tokens: string[];
}

interface TextMatchResult {
  matches: boolean;
  quality: number;
  isFuzzy: boolean;
}

interface MatchOptions {
  allowFuzzy?: boolean;
  tokenPrefixOnly?: boolean;
}

function tokenize(text: string): string[] {
  return text
    .split(/[\s_\-./:,;()[\]{}|]+/)
    .flatMap(segment => {
      if (!segment) return [];
      const split = segment
        .replace(/([A-Z]+)([A-Z][a-z]{2,})/g, '$1 $2')
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .split(' ');
      return split.every(part => part.length >= MIN_SEARCH_LENGTH) ? split : [segment];
    })
    .map(part => part.toLowerCase());
}

export function parseQuery(rawQuery: string): ParsedQuery | null {
  const trimmed = rawQuery.trim();
  const tokens = tokenize(trimmed).filter(tok => tok.length >= MIN_SEARCH_LENGTH);
  if (tokens.length === 0) return null;
  return { raw: trimmed.toLowerCase(), normalized: tokens.join(' '), tokens };
}

function levenshteinDistance(a: string, b: string): number {
  const lenA = a.length;
  const lenB = b.length;

  let prev = new Array<number>(lenB + 1);
  let curr = new Array<number>(lenB + 1);

  for (let j = 0; j <= lenB; j++) {
    prev[j] = j;
  }

  for (let i = 1; i <= lenA; i++) {
    curr[0] = i;
    const charA = a.charCodeAt(i - 1);
    for (let j = 1; j <= lenB; j++) {
      const cost = charA === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[lenB];
}

function maxFuzzyDistance(tokenLength: number): number {
  if (tokenLength < 5) return 0;
  if (tokenLength <= 7) return 1;
  return 2;
}

function matchSingleTokenFuzzy(qToken: string, targetTokens: string[]): number {
  const maxDist = maxFuzzyDistance(qToken.length);
  if (maxDist === 0) return 0;

  let bestQuality = 0;
  for (const tToken of targetTokens) {
    if (Math.abs(qToken.length - tToken.length) > maxDist) continue;
    // Require matching first character for 5-char tokens to prevent unrelated word drift
    if (qToken.length === 5 && qToken[0] !== tToken[0]) continue;
    const dist = levenshteinDistance(qToken, tToken);
    if (dist > 0 && dist <= maxDist) {
      const sim = 1 - dist / Math.max(qToken.length, tToken.length);
      const quality = 0.42 + sim * 0.16;
      if (quality > bestQuality) bestQuality = quality;
    }
  }
  return bestQuality;
}

function matchText(
  query: ParsedQuery,
  target: string,
  options: MatchOptions = {}
): TextMatchResult {
  if (typeof target !== 'string' || !target) {
    return { matches: false, quality: 0, isFuzzy: false };
  }

  const lowerTarget = target.toLowerCase();
  const targetTokens = tokenize(target);
  const normalizedTarget = targetTokens.join(' ');

  if (lowerTarget === query.raw || normalizedTarget === query.normalized) {
    return { matches: true, quality: 1.0, isFuzzy: false };
  }

  if (lowerTarget.startsWith(query.raw) || normalizedTarget.startsWith(query.normalized)) {
    return { matches: true, quality: 0.9, isFuzzy: false };
  }

  if (query.tokens.every(qTok => targetTokens.some(tTok => tTok.startsWith(qTok)))) {
    return { matches: true, quality: 0.82, isFuzzy: false };
  }

  if (options.tokenPrefixOnly) {
    return { matches: false, quality: 0, isFuzzy: false };
  }

  // Inside a word ("zip" in "gzip", "owner" in "homeowners"): well below a word that starts
  // with the query, so it cannot outrank one in a weaker field
  if (lowerTarget.includes(query.raw) || normalizedTarget.includes(query.normalized)) {
    return { matches: true, quality: 0.5, isFuzzy: false };
  }

  if (query.tokens.length > 1 && query.tokens.every(qTok => lowerTarget.includes(qTok))) {
    return { matches: true, quality: 0.45, isFuzzy: false };
  }

  if (options.allowFuzzy) {
    let totalQuality = 0;
    for (const qTok of query.tokens) {
      if (targetTokens.some(tTok => tTok.startsWith(qTok))) {
        totalQuality += 0.82;
      } else {
        const fuzzyQuality = matchSingleTokenFuzzy(qTok, targetTokens);
        if (fuzzyQuality === 0) {
          return { matches: false, quality: 0, isFuzzy: false };
        }
        totalQuality += fuzzyQuality;
      }
    }
    return {
      matches: true,
      quality: totalQuality / query.tokens.length,
      isFuzzy: true,
    };
  }

  return { matches: false, quality: 0, isFuzzy: false };
}

/**
 * Find non-overlapping highlight ranges for all occurrences of query tokens in `text`.
 */
export function getHighlightRanges(text: string, rawQuery: string): Array<[number, number]> {
  const parsed = parseQuery(rawQuery);
  if (!parsed || !text) return [];

  const lowerText = text.toLowerCase();
  const terms = new Set([parsed.raw, ...parsed.tokens]);
  const rawRanges: Array<[number, number]> = [];

  for (const term of terms) {
    let searchFrom = 0;
    while (searchFrom < lowerText.length) {
      const idx = lowerText.indexOf(term, searchFrom);
      if (idx === -1) break;
      rawRanges.push([idx, idx + term.length]);
      searchFrom = idx + term.length;
    }
  }

  rawRanges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged: Array<[number, number]> = [];
  for (const [start, end] of rawRanges) {
    const last = merged[merged.length - 1];
    if (!last || start > last[1]) {
      merged.push([start, end]);
    } else if (end > last[1]) {
      last[1] = end;
    }
  }

  return merged;
}

// Field tier weights (all <= 1.0 so scores remain cleanly normalized in [0, 1])
const WEIGHTS = {
  CLASS_NAME: 1.0,
  DATA_GROUP_LABEL: 1.0,
  PROPERTY_NAME: 0.72,
  NESTED_PROPERTY_NAME: 0.64,
  RELATIONSHIP_NAME: 0.6,
  RELATIONSHIP_TARGET: 0.5,
  ENUM_SMALL: 0.42,
  ENUM_LARGE: 0.3,
  ENUM_HUGE: 0.16,
  CLASS_DESCRIPTION: 0.32,
  PROPERTY_DESCRIPTION: 0.28,
  RELATIONSHIP_DESCRIPTION: 0.24,
  PROPERTY_FORMAT: 0.18,
  PROPERTY_TYPE: 0.12,
  PROPERTY_PATTERN: 0.08,
  DEPRECATED_MULTIPLIER: 0.75,
  CROSS_FIELD_MULTIPLIER: 0.65,
} as const;

function scoreField(weight: number, quality: number, isDeprecated = false): number {
  const base = weight * quality;
  return Number((isDeprecated ? base * WEIGHTS.DEPRECATED_MULTIPLIER : base).toFixed(4));
}

function enumTier(count: number): { weight: number; tokenPrefixOnly: boolean } {
  if (count > HUGE_ENUM_THRESHOLD) {
    return { weight: WEIGHTS.ENUM_HUGE, tokenPrefixOnly: true };
  }
  if (count > LARGE_ENUM_THRESHOLD) {
    return { weight: WEIGHTS.ENUM_LARGE, tokenPrefixOnly: false };
  }
  return { weight: WEIGHTS.ENUM_SMALL, tokenPrefixOnly: false };
}

function pushMatch(
  out: SearchMatch[],
  query: ParsedQuery,
  text: string | undefined,
  weight: number,
  base: Omit<SearchMatch, 'score' | 'isFuzzy'>,
  isDeprecated = false,
  options?: MatchOptions
): void {
  if (!text) return;
  const result = matchText(query, text, options);
  if (!result.matches) return;
  out.push({
    ...base,
    score: scoreField(weight, result.quality, isDeprecated),
    ...(result.isFuzzy ? { isFuzzy: true } : {}),
  });
}

function collectIdentifierMatches(
  cls: LexiconClass,
  query: ParsedQuery,
  multiplier = 1
): SearchMatch[] {
  const matches: SearchMatch[] = [];

  pushMatch(
    matches,
    query,
    cls.type,
    WEIGHTS.CLASS_NAME * multiplier,
    { type: 'class', field: 'type', value: cls.type },
    cls.is_deprecated,
    { allowFuzzy: true }
  );

  Object.keys(cls.properties || {}).forEach(propName => {
    pushMatch(
      matches,
      query,
      propName,
      WEIGHTS.PROPERTY_NAME * multiplier,
      { type: 'property', field: 'name', value: propName },
      cls.deprecated_properties?.[propName] === true,
      { allowFuzzy: true }
    );
  });

  Object.keys(cls.relationships || {}).forEach(relName => {
    pushMatch(
      matches,
      query,
      relName,
      WEIGHTS.RELATIONSHIP_NAME * multiplier,
      { type: 'relationship', field: 'name', value: relName },
      cls.deprecated_relationships?.[relName] === true,
      { allowFuzzy: true }
    );
  });

  return matches;
}

function searchNestedProperties(
  parentPropName: string,
  nestedProps: Record<string, LexiconProperty>,
  query: ParsedQuery,
  isParentDeprecated: boolean,
  matches: SearchMatch[]
): void {
  Object.entries(nestedProps).forEach(([nestedName, nestedData]) => {
    const base = {
      type: 'property' as const,
      field: 'nested',
      value: parentPropName,
      nestedPath: nestedName,
    };

    pushMatch(matches, query, nestedName, WEIGHTS.NESTED_PROPERTY_NAME, base, isParentDeprecated, {
      allowFuzzy: true,
    });
    pushMatch(
      matches,
      query,
      nestedData.comment,
      WEIGHTS.PROPERTY_DESCRIPTION,
      base,
      isParentDeprecated
    );

    if (nestedData.enum) {
      const validEnums = nestedData.enum.filter(v => v !== null);
      const { weight, tokenPrefixOnly } = enumTier(validEnums.length);
      validEnums.forEach(enumValue => {
        pushMatch(
          matches,
          query,
          enumValue,
          weight,
          { ...base, matchedEnumValue: enumValue },
          isParentDeprecated,
          { tokenPrefixOnly }
        );
      });
    }
  });
}

function collectClassMatches(cls: LexiconClass, query: ParsedQuery): SearchMatch[] {
  const matches = collectIdentifierMatches(cls, query);

  pushMatch(
    matches,
    query,
    cls.description,
    WEIGHTS.CLASS_DESCRIPTION,
    { type: 'class', field: 'description', value: cls.type },
    cls.is_deprecated
  );

  Object.entries(cls.properties || {}).forEach(([propName, propData]) => {
    const depEntry = cls.deprecated_properties?.[propName];
    const isWholePropDeprecated = depEntry === true;
    const deprecatedEnumSet = Array.isArray(depEntry) ? new Set(depEntry) : null;
    const typeString = Array.isArray(propData.type) ? propData.type.join(' | ') : propData.type;

    const scalarFields: Array<[string | undefined, string, number]> = [
      [propData.comment, 'description', WEIGHTS.PROPERTY_DESCRIPTION],
      [propData.format, 'format', WEIGHTS.PROPERTY_FORMAT],
      [typeString, 'type', WEIGHTS.PROPERTY_TYPE],
      [propData.pattern, 'pattern', WEIGHTS.PROPERTY_PATTERN],
    ];
    scalarFields.forEach(([text, field, weight]) => {
      pushMatch(
        matches,
        query,
        text,
        weight,
        { type: 'property', field, value: propName },
        isWholePropDeprecated
      );
    });

    if (propData.enum) {
      const validEnums = propData.enum.filter(v => v !== null);
      const { weight, tokenPrefixOnly } = enumTier(validEnums.length);
      validEnums.forEach(enumValue => {
        const isDeprecatedEnum =
          isWholePropDeprecated || (deprecatedEnumSet?.has(enumValue) ?? false);
        pushMatch(
          matches,
          query,
          enumValue,
          weight,
          { type: 'property', field: 'enum', value: propName, matchedEnumValue: enumValue },
          isDeprecatedEnum,
          { tokenPrefixOnly }
        );
      });
    }

    if (propData.properties) {
      searchNestedProperties(propName, propData.properties, query, isWholePropDeprecated, matches);
    }
  });

  Object.entries(cls.relationships || {}).forEach(([relName, relData]) => {
    const isRelDeprecated = cls.deprecated_relationships?.[relName] === true;

    (relData.targets || []).forEach(target => {
      pushMatch(
        matches,
        query,
        target,
        WEIGHTS.RELATIONSHIP_TARGET,
        { type: 'relationship', field: 'target', value: relName },
        isRelDeprecated,
        { allowFuzzy: true }
      );
    });

    pushMatch(
      matches,
      query,
      relData.comment,
      WEIGHTS.RELATIONSHIP_DESCRIPTION,
      { type: 'relationship', field: 'description', value: relName },
      isRelDeprecated
    );
  });

  return matches;
}

/**
 * For multi-word queries like "sales price", if no single field matched all tokens,
 * allow matching when every token matches an identifier across the class.
 */
function collectCrossFieldMatches(cls: LexiconClass, query: ParsedQuery): SearchMatch[] {
  if (query.tokens.length < 2) return [];

  const seen = new Set<string>();
  const combined: SearchMatch[] = [];

  for (const tok of query.tokens) {
    const hits = collectIdentifierMatches(
      cls,
      { raw: tok, normalized: tok, tokens: [tok] },
      WEIGHTS.CROSS_FIELD_MULTIPLIER
    );
    if (hits.length === 0) return [];
    hits.forEach(hit => {
      const key = `${hit.type}:${hit.field}:${hit.value}`;
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(hit);
      }
    });
  }

  return combined;
}

function rankByMatches<T>(
  items: T[],
  matchesOf: (item: T) => SearchMatch[],
  nameOf: (item: T) => string
): Array<T & { _searchMatches: SearchMatch[] }> {
  return items
    .map(item => ({ item, matches: matchesOf(item) }))
    .filter(({ matches }) => matches.length > 0)
    .map(({ item, matches }) => ({
      item,
      matches,
      maxScore: Math.max(...matches.map(m => m.score)),
      breadth: new Set(matches.map(m => `${m.type}:${m.value}`)).size,
    }))
    .sort(
      (a, b) =>
        b.maxScore - a.maxScore ||
        b.breadth - a.breadth ||
        nameOf(a.item).localeCompare(nameOf(b.item))
    )
    .map(({ item, matches }) => ({ ...item, _searchMatches: matches }));
}

export function searchClasses(classes: LexiconClass[], rawQuery: string): LexiconClass[] {
  const query = parseQuery(rawQuery);
  if (!query) return [];

  return rankByMatches(
    classes,
    cls => {
      const direct = collectClassMatches(cls, query);
      return direct.length > 0 ? direct : collectCrossFieldMatches(cls, query);
    },
    cls => cls.type
  );
}

export function searchDataGroups(dataGroups: DataGroup[], rawQuery: string): DataGroup[] {
  const query = parseQuery(rawQuery);
  if (!query) return [];

  return rankByMatches(
    dataGroups,
    group => {
      const matches: SearchMatch[] = [];

      pushMatch(
        matches,
        query,
        group.label,
        WEIGHTS.DATA_GROUP_LABEL,
        { type: 'class', field: 'type', value: group.label },
        false,
        { allowFuzzy: true }
      );

      (group.relationships || []).forEach(rel => {
        const relKey = `${rel.from}_to_${rel.to}`;
        const isDeprecated =
          group.deprecated_relationships?.includes(rel.relationship_type) ?? false;

        pushMatch(
          matches,
          query,
          rel.relationship_type,
          WEIGHTS.RELATIONSHIP_NAME,
          { type: 'relationship', field: 'name', value: relKey },
          isDeprecated,
          { allowFuzzy: true }
        );
        pushMatch(
          matches,
          query,
          rel.from,
          WEIGHTS.RELATIONSHIP_TARGET,
          { type: 'relationship', field: 'from', value: relKey },
          isDeprecated,
          { allowFuzzy: true }
        );
        pushMatch(
          matches,
          query,
          rel.to,
          WEIGHTS.RELATIONSHIP_TARGET,
          { type: 'relationship', field: 'to', value: relKey },
          isDeprecated,
          { allowFuzzy: true }
        );
      });

      return matches;
    },
    group => group.label
  );
}

export function searchCommonPatterns(patterns: CommonPattern[], rawQuery: string): CommonPattern[] {
  const query = parseQuery(rawQuery);
  if (!query) return [];

  return rankByMatches(
    patterns,
    pattern => {
      const matches: SearchMatch[] = [];
      const fields: Array<[string | undefined, string, number, boolean]> = [
        [pattern.type, 'type', WEIGHTS.CLASS_NAME, true],
        [pattern.properties.format || pattern.format, 'format', WEIGHTS.PROPERTY_NAME, true],
        [pattern.properties.description, 'description', WEIGHTS.PROPERTY_DESCRIPTION, false],
        [pattern.properties.type, 'dataType', WEIGHTS.PROPERTY_TYPE, false],
        [pattern.properties.pattern, 'pattern', WEIGHTS.PROPERTY_PATTERN, false],
      ];
      fields.forEach(([text, field, weight, allowFuzzy]) => {
        pushMatch(
          matches,
          query,
          text,
          weight,
          { type: 'class', field, value: pattern.type },
          false,
          { allowFuzzy }
        );
      });
      return matches;
    },
    pattern => pattern.type
  );
}

/**
 * Best match score of a result list. Every search above returns its list best-first,
 * so the head carries the list's top score; this is what orders sections across types.
 */
export function topScore(results: Array<{ _searchMatches?: SearchMatch[] }>): number {
  return Math.max(0, ...(results[0]?._searchMatches ?? []).map(m => m.score));
}

/**
 * Where a class's best match is, for the line under its name in the result list:
 * "plus_four_postal_code (description)", "content_encoding: tar.gz". Nothing when the
 * name itself is the best match.
 */
export function matchHint(matches: SearchMatch[] = []): string | undefined {
  const best = matches.reduce<SearchMatch | undefined>(
    (top, match) => (top && top.score >= match.score ? top : match),
    undefined
  );
  if (!best) return undefined;
  if (best.type === 'class') return best.field === 'description' ? 'Description' : undefined;
  if (best.field === 'name' || best.field === 'target') return best.value;
  if (best.field === 'enum') return `${best.value}: ${best.matchedEnumValue}`;
  if (best.field === 'nested') return `${best.value}.${best.nestedPath}`;
  return `${best.value} (${best.field})`;
}
