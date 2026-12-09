import React, { useState, useEffect, useRef } from 'react';
import {
  LexiconClass,
  LexiconTag,
  LexiconProperty,
  LexiconRelationship,
  SearchMatch,
} from '../types/lexicon';
import { schemaService, extractHTTPRequestRules } from '../services/schemaService';
import dataService from '../services/dataService';
import { toggleInSet } from '../utils/toggleInSet';
import HighlightedText from './HighlightedText';

interface LexiconClassViewerProps {
  classes: LexiconClass[];
  searchTerm?: string;
  expandByDefault?: boolean;
}

const AUTO_EXPAND_LIMIT = 5;
const SEARCH_ENUM_PREVIEW_LIMIT = 12;
const BROWSE_ENUM_PREVIEW_LIMIT = 50;
const BROWSE_ENUM_INITIAL_COUNT = 24;

const getClassKey = (cls: LexiconClass): string => `${cls.container_name}/${cls.type}`;

const LexiconClassViewer: React.FC<LexiconClassViewerProps> = ({
  classes,
  searchTerm,
  expandByDefault = false,
}) => {
  const [expandedClasses, setExpandedClasses] = useState<Set<string>>(new Set());
  const [showAllFieldsClasses, setShowAllFieldsClasses] = useState<Set<string>>(new Set());
  const [expandedEnumLists, setExpandedEnumLists] = useState<Set<string>>(new Set());
  const [expandedDeprecatedValues, setExpandedDeprecatedValues] = useState<Set<string>>(new Set());
  const [expandedDeprecatedClasses, setExpandedDeprecatedClasses] = useState<boolean>(false);
  const [expandedDeprecatedProperties, setExpandedDeprecatedProperties] = useState<Set<string>>(
    new Set()
  );
  const [expandedDeprecatedRelationships, setExpandedDeprecatedRelationships] = useState<
    Set<string>
  >(new Set());
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const [schemaManifest, setSchemaManifest] = useState<Record<string, { ipfsCid: string }>>({});
  const [isBlockchainClass, setIsBlockchainClass] = useState<Set<string>>(new Set());
  const validationRulesRef = useRef<HTMLElement>(null);

  // Auto-expand top classes with matches and reveal matched deprecated items
  useEffect(() => {
    const newExpanded = new Set<string>();
    const newExpandedDeprecatedProps = new Set<string>();
    const newExpandedDeprecatedValues = new Set<string>();
    const newExpandedDeprecatedRels = new Set<string>();

    if (expandByDefault) {
      classes.forEach(cls => {
        newExpanded.add(getClassKey(cls));
      });
    }

    if (searchTerm) {
      let expandedCount = 0;

      classes.forEach(cls => {
        const clsKey = getClassKey(cls);
        const matches = cls._searchMatches || [];
        const hasInnerMatches = matches.some(m => m.type !== 'class' || m.field === 'description');

        if (
          !expandByDefault &&
          !cls.is_deprecated &&
          hasInnerMatches &&
          expandedCount < AUTO_EXPAND_LIMIT
        ) {
          newExpanded.add(clsKey);
          expandedCount++;
        }

        matches.forEach(m => {
          if (m.type === 'property') {
            const depEntry = cls.deprecated_properties?.[m.value];
            if (depEntry === true) {
              newExpandedDeprecatedProps.add(clsKey);
            } else if (
              Array.isArray(depEntry) &&
              m.field === 'enum' &&
              m.matchedEnumValue &&
              depEntry.includes(m.matchedEnumValue)
            ) {
              newExpandedDeprecatedValues.add(`${clsKey}-${m.value}`);
            }
          } else if (
            m.type === 'relationship' &&
            cls.deprecated_relationships?.[m.value] === true
          ) {
            newExpandedDeprecatedRels.add(clsKey);
          }
        });
      });
    }

    setExpandedClasses(newExpanded);
    setExpandedDeprecatedProperties(newExpandedDeprecatedProps);
    setExpandedDeprecatedValues(newExpandedDeprecatedValues);
    setExpandedDeprecatedRelationships(newExpandedDeprecatedRels);
    setShowAllFieldsClasses(new Set());
    setExpandedEnumLists(new Set());
  }, [searchTerm, classes, expandByDefault]);

  // Load schema manifest and blockchain classes
  useEffect(() => {
    let active = true;
    schemaService.getManifest().then(manifest => {
      if (active) setSchemaManifest(manifest);
    });

    const lexiconData = dataService.getAllData();
    const blockchainTag = lexiconData.tags.find((tag: LexiconTag) => tag.name === 'blockchain');
    if (blockchainTag) {
      setIsBlockchainClass(new Set(blockchainTag.classes));
    }

    return () => {
      active = false;
    };
  }, []);

  const copyToClipboard = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedValue(value);
      setTimeout(() => setCopiedValue(null), 2000);
    } catch {
      const textArea = document.createElement('textarea');
      textArea.value = value;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      setCopiedValue(value);
      setTimeout(() => setCopiedValue(null), 2000);
    }
  };

  const scrollToCommonPattern = (format: string) => {
    const patternsSection = document.querySelector('.patterns-section');

    if (patternsSection) {
      patternsSection.scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => {
        const patternCards = document.querySelectorAll('.pattern-card');

        patternCards.forEach(card => {
          const patternName = card.querySelector('.pattern-name')?.textContent;

          const formatToTypeMap: { [key: string]: string } = {
            currency: 'currency',
            currancy: 'currency',
            date: 'date',
            uri: 'uri',
            'ipfs-uri': 'ipfs_uri',
            ipfs_uri: 'ipfs_uri',
            rate_percent: 'rate_percent',
          };

          const expectedType = formatToTypeMap[format];

          if (patternName === expectedType) {
            card.classList.add('pattern-highlighted');
            setTimeout(() => card.classList.remove('pattern-highlighted'), 3000);
          }
        });
      }, 500);
    }
  };

  const matchesOf = (cls: LexiconClass): SearchMatch[] => (searchTerm && cls._searchMatches) || [];

  const findMatch = (
    cls: LexiconClass,
    type: SearchMatch['type'],
    field: string,
    value?: string
  ): SearchMatch | undefined =>
    matchesOf(cls).find(
      m => m.type === type && m.field === field && (value === undefined || m.value === value)
    );

  const propertyMatches = (cls: LexiconClass, propName: string, field?: string): SearchMatch[] =>
    matchesOf(cls).filter(
      m => m.type === 'property' && m.value === propName && (!field || m.field === field)
    );

  const getPropertyBestScore = (cls: LexiconClass, propName: string): number =>
    Math.max(0, ...propertyMatches(cls, propName).map(m => m.score));

  const getMatchedEnumSet = (cls: LexiconClass, propName: string): Set<string> =>
    new Set(
      propertyMatches(cls, propName, 'enum')
        .map(m => m.matchedEnumValue)
        .filter((v): v is string => Boolean(v))
    );

  const getMatchedNestedKeys = (cls: LexiconClass, propName: string): Set<string> =>
    new Set(
      propertyMatches(cls, propName, 'nested')
        .map(m => m.nestedPath)
        .filter((v): v is string => Boolean(v))
    );

  const getMatchedTargetMap = (cls: LexiconClass, relName: string): Map<string, boolean> =>
    new Map(
      matchesOf(cls)
        .filter(
          (m): m is SearchMatch & { matchedTarget: string } =>
            m.type === 'relationship' &&
            m.field === 'target' &&
            m.value === relName &&
            Boolean(m.matchedTarget)
        )
        .map(m => [m.matchedTarget, Boolean(m.isFuzzy)])
    );

  const formatPropertyType = (type: string | string[]): string =>
    Array.isArray(type) ? type.join(' | ') : type;

  // Validation rules for specific properties within source_http_request
  const getPropertyPatterns = (
    propertyName: string
  ): { patterns: string[]; conditionalPatterns: string[] } => {
    const patterns: string[] = [];
    const conditionalPatterns: string[] = [];

    const httpRequestRules = extractHTTPRequestRules();

    switch (propertyName) {
      case 'url':
        break;
      case 'multiValueQueryString':
        patterns.push('^[^=]+=[^&]*(&[^=]+=[^&]*)*$');
        break;
      case 'contentType':
      case 'content-type':
        patterns.push("^[a-zA-Z0-9!#$%&'*+-.^_`|~]+/[a-zA-Z0-9!#$%&'*+-.^_`|~]+$");
        break;
      case 'authorization':
        patterns.push('^Bearer\\s+[A-Za-z0-9-_=]+\\.[A-Za-z0-9-_=]+\\.?[A-Za-z0-9-_.+/=]*$');
        patterns.push('^Basic\\s+[A-Za-z0-9+/=]+$');
        break;
    }

    if (httpRequestRules[propertyName]) {
      conditionalPatterns.push(...httpRequestRules[propertyName]);
    }

    return { patterns, conditionalPatterns };
  };

  const getConditionalValidationRules = (
    cls: LexiconClass
  ): Array<{
    title: string;
    condition: string;
    requirement: string | null;
    restriction: string | null;
    icon: string;
  }> => {
    if (!Array.isArray(cls.allOf) || cls.allOf.length === 0) {
      return [];
    }

    const rules: Array<{
      title: string;
      condition: string;
      requirement: string | null;
      restriction: string | null;
      icon: string;
    }> = [];

    for (const entry of cls.allOf) {
      const ifClause = entry.if as Record<string, unknown> | undefined;
      const thenClause = entry.then as Record<string, unknown> | undefined;
      if (!ifClause || !thenClause) continue;

      const ifProps = (ifClause.properties || {}) as Record<string, Record<string, unknown>>;
      const conditions: string[] = [];
      for (const [propName, constraint] of Object.entries(ifProps)) {
        if ('const' in constraint) {
          conditions.push(`${propName} = ${JSON.stringify(constraint.const)}`);
        } else if (Array.isArray(constraint.enum)) {
          conditions.push(`${propName} in [${constraint.enum.join(', ')}]`);
        }
      }
      if (conditions.length === 0) continue;

      const thenRequired = Array.isArray(thenClause.required)
        ? (thenClause.required as string[])
        : [];
      const thenProps = (thenClause.properties || {}) as Record<string, Record<string, unknown>>;
      const requiredFields: string[] = [];
      const nullOnlyFields: string[] = [];

      for (const [propName, constraint] of Object.entries(thenProps)) {
        if (constraint.type === 'null') {
          nullOnlyFields.push(propName);
        } else if (thenRequired.includes(propName) && typeof constraint.type === 'string') {
          requiredFields.push(`${propName} (${constraint.type})`);
        }
      }
      for (const req of thenRequired) {
        if (!thenProps[req]) {
          requiredFields.push(req);
        }
      }

      const conditionText = conditions.join(' and ');
      rules.push({
        title: conditionText,
        condition: `When ${conditionText}`,
        requirement:
          requiredFields.length > 0 ? `Must provide: ${requiredFields.join(', ')}` : null,
        restriction:
          nullOnlyFields.length > 0
            ? `Must be omitted or null: ${nullOnlyFields.join(', ')}`
            : null,
        icon: '⚖️',
      });
    }

    return rules;
  };

  const nonDeprecatedClasses = classes.filter(cls => !cls.is_deprecated);
  const deprecatedClasses = classes.filter(cls => cls.is_deprecated);

  const renderClass = (cls: LexiconClass) => {
    const clsKey = getClassKey(cls);
    const isExpanded = expandedClasses.has(clsKey);
    const showAllFields = showAllFieldsClasses.has(clsKey);
    const matches = matchesOf(cls);

    const classNameMatch = findMatch(cls, 'class', 'type');
    const classDescMatch = findMatch(cls, 'class', 'description');

    const matchedPropsSet = new Set(matches.filter(m => m.type === 'property').map(m => m.value));
    const matchedRelsSet = new Set(
      matches.filter(m => m.type === 'relationship').map(m => m.value)
    );

    const summaryParts = [
      matchedPropsSet.size > 0 &&
        `${matchedPropsSet.size} propert${matchedPropsSet.size === 1 ? 'y' : 'ies'}`,
      matchedRelsSet.size > 0 &&
        `${matchedRelsSet.size} relationship${matchedRelsSet.size === 1 ? '' : 's'}`,
    ].filter(Boolean);

    const matchSummary =
      summaryParts.length > 0
        ? `Found in ${summaryParts.join(' and ')}`
        : classDescMatch
          ? 'Matched in class description'
          : classNameMatch?.isFuzzy
            ? 'Approximate class name match'
            : null;

    const totalPropCount = Object.keys(cls.properties || {}).length;
    const totalRelCount = Object.keys(cls.relationships || {}).length;
    const filterFields = !showAllFields && matchedPropsSet.size + matchedRelsSet.size > 0;
    const isFilteringFields =
      filterFields &&
      (matchedPropsSet.size < totalPropCount || matchedRelsSet.size < totalRelCount);
    const shouldShowProperty = (propName: string): boolean =>
      !filterFields || matchedPropsSet.has(propName);
    const shouldShowRelationship = (relName: string): boolean =>
      !filterFields || matchedRelsSet.has(relName);

    return (
      <div
        key={clsKey}
        className={`method-list-item ${cls.is_deprecated ? 'method-list-item-deprecated' : ''}`}
        data-type={cls.type}
      >
        <div className="method-list-item-label">
          <div className="method-list-item-header">
            <div className="method-list-item-label-name">
              <HighlightedText
                text={cls.type}
                query={classNameMatch ? searchTerm : undefined}
                isFuzzy={Boolean(classNameMatch?.isFuzzy)}
              />
            </div>
            <button
              type="button"
              className="expand-button"
              onClick={() => setExpandedClasses(prev => toggleInSet(prev, clsKey))}
              aria-label={isExpanded ? 'Collapse' : 'Expand'}
            >
              {isExpanded ? '−' : '+'}
            </button>
          </div>
          {matchSummary && <div className="search-match-indicator">{matchSummary}</div>}
          {cls.is_deprecated && <div className="deprecated-badge">DEPRECATED</div>}
        </div>
        {isExpanded && (
          <div className="method-list-item-content">
            {searchTerm && (isFilteringFields || showAllFields) && (
              <div className="search-card-toolbar">
                <span className="search-card-toolbar-label">
                  {showAllFields ? 'Showing full class' : 'Showing matching fields only'}
                </span>
                <button
                  type="button"
                  className="search-show-all-toggle"
                  onClick={() => setShowAllFieldsClasses(prev => toggleInSet(prev, clsKey))}
                >
                  {showAllFields ? 'Show matches only' : 'Show full class'}
                </button>
              </div>
            )}

            {cls.description && (
              <div className="class-description-section">
                <div className="class-description">
                  {classDescMatch ? (
                    <HighlightedText text={cls.description} query={searchTerm} />
                  ) : (
                    cls.description
                  )}
                </div>
              </div>
            )}

            {(() => {
              const hasSourceUrl = Boolean(cls.source_url);
              const hasJsonSchema = Boolean(
                isBlockchainClass.has(cls.type) && schemaManifest[cls.type]
              );
              const hasSingleExample = Boolean(
                cls.example &&
                  isBlockchainClass.has(cls.type) &&
                  schemaManifest[`${cls.type}_example`]
              );
              const hasMultipleExamples = Boolean(cls.examples && cls.examples.length > 0);
              const hasBoilerplate =
                hasSourceUrl || hasJsonSchema || hasSingleExample || hasMultipleExamples;

              if (!hasBoilerplate) return null;

              const boilerplateContent = (
                <>
                  {cls.source_url && (
                    <div className="class-source-section">
                      <div className="class-source">
                        <span className="source-label">Source URL:</span>
                        <div className="source-details">
                          <span className="source-type">Type: {cls.source_url.type}</span>
                          <span className="source-format">Format: {cls.source_url.format}</span>
                        </div>
                        {cls.source_url.comment && (
                          <div className="source-description">{cls.source_url.comment}</div>
                        )}
                      </div>
                    </div>
                  )}

                  {hasJsonSchema && (
                    <div className="json-schema-section">
                      <div className="json-schema-link">
                        <span className="json-schema-label">JSON Schema:</span>
                        <a
                          href={schemaService.getIPFSUrl(schemaManifest[cls.type].ipfsCid)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ipfs-download-link"
                          title="Download schema from IPFS"
                        >
                          📥 Download from IPFS
                        </a>
                        <button
                          type="button"
                          className={`cid-copy-button ${copiedValue === schemaManifest[cls.type].ipfsCid ? 'cid-copy-button-copied' : ''}`}
                          onClick={() => copyToClipboard(schemaManifest[cls.type].ipfsCid)}
                          title="Click to copy CID to clipboard"
                        >
                          {copiedValue === schemaManifest[cls.type].ipfsCid
                            ? '✓ Copied!'
                            : `CID: ${schemaManifest[cls.type].ipfsCid}`}
                        </button>
                      </div>
                    </div>
                  )}

                  {hasSingleExample && (
                    <div className="json-example-section">
                      <div className="json-example-link">
                        <span className="json-example-label">JSON Example:</span>
                        <a
                          href={schemaService.getIPFSUrl(
                            schemaManifest[`${cls.type}_example`].ipfsCid
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ipfs-download-link"
                          title="Download example from IPFS"
                        >
                          📥 Download from IPFS
                        </a>
                        <button
                          type="button"
                          className={`cid-copy-button ${copiedValue === schemaManifest[`${cls.type}_example`].ipfsCid ? 'cid-copy-button-copied' : ''}`}
                          onClick={() =>
                            copyToClipboard(schemaManifest[`${cls.type}_example`].ipfsCid)
                          }
                          title="Click to copy CID to clipboard"
                        >
                          {copiedValue === schemaManifest[`${cls.type}_example`].ipfsCid
                            ? '✓ Copied!'
                            : `CID: ${schemaManifest[`${cls.type}_example`].ipfsCid}`}
                        </button>
                      </div>
                    </div>
                  )}

                  {hasMultipleExamples && cls.examples && (
                    <div className="json-examples-section">
                      <h4>JSON Examples:</h4>
                      <div className="examples-list">
                        {cls.examples.map((example, idx) => {
                          if (cls.type === 'relationship' && 'type' in example) {
                            const exampleType = (example as Record<string, unknown>).type as string;
                            const exampleKey = `${cls.type}_${exampleType}_example`;
                            const exampleCid = schemaManifest[exampleKey]?.ipfsCid;

                            if (exampleCid) {
                              const ipfsUrl = `https://ipfs.filebase.io/ipfs/${exampleCid}`;
                              return (
                                <div key={idx} className="example-item">
                                  <div className="example-header">
                                    <span className="example-label">{exampleType}:</span>
                                  </div>
                                  <div className="example-content">
                                    <div className="example-ipfs-links">
                                      <a
                                        href={ipfsUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="ipfs-download-link"
                                        title="Download example from IPFS"
                                      >
                                        📥 Download from IPFS
                                      </a>
                                      <button
                                        type="button"
                                        className={`cid-copy-button ${copiedValue === exampleCid ? 'cid-copy-button-copied' : ''}`}
                                        onClick={() => copyToClipboard(exampleCid)}
                                        title="Click to copy CID to clipboard"
                                      >
                                        {copiedValue === exampleCid
                                          ? '✓ Copied!'
                                          : `CID: ${exampleCid}`}
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            }
                          }

                          const serialized = JSON.stringify(example, null, 2);
                          return (
                            <div key={idx} className="example-item">
                              <div className="example-header">
                                <span className="example-label">Example {idx + 1}:</span>
                                {(() => {
                                  const desc = (example as Record<string, unknown>).description;
                                  return typeof desc === 'string' ? (
                                    <span className="example-description">{desc}</span>
                                  ) : null;
                                })()}
                              </div>
                              <div className="example-content">
                                <button
                                  type="button"
                                  className={`example-copy-button ${copiedValue === serialized ? 'example-copy-button-copied' : ''}`}
                                  onClick={() => copyToClipboard(serialized)}
                                  title="Click to copy example to clipboard"
                                >
                                  {copiedValue === serialized ? '✓ Copied!' : 'Copy Example'}
                                </button>
                                <div className="example-json">
                                  <pre>{serialized}</pre>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              );

              if (searchTerm && !showAllFields) {
                return (
                  <details className="search-boilerplate-details">
                    <summary>Schema &amp; Examples</summary>
                    <div className="search-boilerplate-content">{boilerplateContent}</div>
                  </details>
                );
              }

              return boilerplateContent;
            })()}

            {/* Conditional Validation Rules (from class allOf if/then) */}
            {(() => {
              const conditionalRules = getConditionalValidationRules(cls);
              if (conditionalRules.length === 0) return null;

              return (
                <section
                  className="validation-rules-section"
                  ref={validationRulesRef}
                  aria-label="Validation Rules"
                >
                  <h4>Validation Rules:</h4>
                  <div className="validation-rules-list">
                    {conditionalRules.map((rule, ruleIdx) => (
                      <div key={ruleIdx} className="validation-rule-card">
                        <div className="validation-rule-header">
                          <span className="validation-rule-icon">{rule.icon}</span>
                          <span className="validation-rule-method">{rule.title}</span>
                        </div>
                        <div className="validation-rule-content">
                          <div className="validation-rule-condition">
                            <strong>Condition:</strong> {rule.condition}
                          </div>
                          {rule.requirement && (
                            <div className="validation-rule-requirement">
                              <strong>Required:</strong> {rule.requirement}
                            </div>
                          )}
                          {rule.restriction && (
                            <div className="validation-rule-restriction">
                              <strong>Disallowed:</strong> {rule.restriction}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })()}

            {(() => {
              const visibleEntries = Object.entries(cls.properties || {}).filter(([propName]) =>
                shouldShowProperty(propName)
              );

              if (visibleEntries.length === 0) return null;

              const sortEntries = (entries: Array<[string, LexiconProperty]>) =>
                entries.sort(
                  ([a], [b]) => getPropertyBestScore(cls, b) - getPropertyBestScore(cls, a)
                );

              const nonDeprecatedProps = sortEntries(
                visibleEntries.filter(
                  ([propName]) => cls.deprecated_properties?.[propName] !== true
                )
              );
              const deprecatedProps = sortEntries(
                visibleEntries.filter(
                  ([propName]) => cls.deprecated_properties?.[propName] === true
                )
              );

              const renderProperty = (
                propName: string,
                propData: LexiconProperty,
                isDeprecated: boolean = false
              ) => {
                const isMatchedProperty = matchedPropsSet.has(propName);
                const propNameMatch = findMatch(cls, 'property', 'name', propName);
                const typeMatch = findMatch(cls, 'property', 'type', propName);
                const patternMatch = findMatch(cls, 'property', 'pattern', propName);
                const formatMatch = findMatch(cls, 'property', 'format', propName);
                const descMatch = findMatch(cls, 'property', 'description', propName);
                const matchedEnumSet = getMatchedEnumSet(cls, propName);
                const matchedNestedKeys = getMatchedNestedKeys(cls, propName);

                const deprecatedValue = cls.deprecated_properties?.[propName];
                const deprecatedEnumSet = Array.isArray(deprecatedValue)
                  ? new Set(deprecatedValue)
                  : null;
                const propertyKey = `${clsKey}-${propName}`;

                const activeEnums = propData.enum
                  ? [...propData.enum]
                      .filter(
                        (value): value is string =>
                          value !== null && !(deprecatedEnumSet?.has(value) ?? false)
                      )
                      .sort((a, b) => a.localeCompare(b))
                  : [];

                const matchedActiveEnums = activeEnums.filter(value => matchedEnumSet.has(value));

                const isEnumListExpanded = expandedEnumLists.has(propertyKey);
                const showingMatchedOnly =
                  matchedActiveEnums.length > 0 && matchedActiveEnums.length < activeEnums.length;
                const collapsedEnums = showingMatchedOnly
                  ? matchedActiveEnums
                  : activeEnums.length >
                      (searchTerm ? SEARCH_ENUM_PREVIEW_LIMIT : BROWSE_ENUM_PREVIEW_LIMIT)
                    ? activeEnums.slice(
                        0,
                        searchTerm ? SEARCH_ENUM_PREVIEW_LIMIT : BROWSE_ENUM_INITIAL_COUNT
                      )
                    : activeEnums;
                const canCollapseEnums = collapsedEnums.length < activeEnums.length;
                const visibleActiveEnums = isEnumListExpanded ? activeEnums : collapsedEnums;

                const deprecatedEnums = deprecatedEnumSet
                  ? [...(propData.enum || [])]
                      .filter(
                        (value): value is string => value !== null && deprecatedEnumSet.has(value)
                      )
                      .sort((a, b) => a.localeCompare(b))
                  : [];
                const isDeprecatedValuesExpanded = expandedDeprecatedValues.has(propertyKey);

                return (
                  <React.Fragment key={propName}>
                    <div
                      className={`method-list-item method-list-item-isChild ${isMatchedProperty ? 'property-matched' : ''} ${isDeprecated ? 'property-deprecated' : ''}`}
                    >
                      <div className="method-list-item-label">
                        <div className="method-list-item-label-name">
                          <span className="property-name">
                            {propNameMatch ? (
                              <HighlightedText
                                text={propName}
                                query={searchTerm}
                                isFuzzy={Boolean(propNameMatch.isFuzzy)}
                              />
                            ) : (
                              propName
                            )}
                          </span>
                          {cls.required?.includes(propName) && (
                            <span className="required-badge" title="This field is required">
                              Required
                            </span>
                          )}
                        </div>
                        <div className="method-list-item-label-type">
                          <span className="property-type-label">Data Type</span>
                          <span className="property-type-value">
                            {typeMatch ? (
                              <HighlightedText
                                text={formatPropertyType(propData.type)}
                                query={searchTerm}
                              />
                            ) : (
                              formatPropertyType(propData.type)
                            )}
                          </span>
                        </div>
                        {activeEnums.length > 0 && (
                          <div className="method-list-item-label-enum">
                            <span className="enum-label">
                              Possible Values
                              {!isEnumListExpanded && showingMatchedOnly
                                ? ` (${visibleActiveEnums.length} matching of ${activeEnums.length})`
                                : activeEnums.length > BROWSE_ENUM_PREVIEW_LIMIT
                                  ? ` (${activeEnums.length})`
                                  : ''}
                              :
                            </span>
                            <div className="enum-values">
                              {visibleActiveEnums.map((value, idx) => (
                                <button
                                  type="button"
                                  key={idx}
                                  className={`enum-value ${copiedValue === value ? 'enum-value-copied' : ''}`}
                                  onClick={() => copyToClipboard(value)}
                                  title="Click to copy to clipboard"
                                >
                                  {copiedValue === value ? (
                                    '✓ Copied!'
                                  ) : matchedEnumSet.has(value) ? (
                                    <HighlightedText text={value} query={searchTerm} />
                                  ) : (
                                    value
                                  )}
                                </button>
                              ))}
                              {canCollapseEnums && (
                                <button
                                  type="button"
                                  className="search-show-all-toggle"
                                  onClick={() =>
                                    setExpandedEnumLists(prev => toggleInSet(prev, propertyKey))
                                  }
                                >
                                  {isEnumListExpanded
                                    ? 'Show fewer'
                                    : `Show all ${activeEnums.length} values`}
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {deprecatedEnums.length > 0 && (
                          <div className="deprecated-values-section">
                            <button
                              type="button"
                              className="deprecated-values-toggle"
                              onClick={() =>
                                setExpandedDeprecatedValues(prev => toggleInSet(prev, propertyKey))
                              }
                              aria-label={
                                isDeprecatedValuesExpanded
                                  ? 'Collapse deprecated values'
                                  : 'Expand deprecated values'
                              }
                            >
                              <span className="deprecated-values-label">Deprecated Values:</span>
                              <span className="deprecated-values-arrow">
                                {isDeprecatedValuesExpanded ? '−' : '+'}
                              </span>
                            </button>

                            {isDeprecatedValuesExpanded && (
                              <div className="deprecated-values-content">
                                <div className="enum-values">
                                  {deprecatedEnums.map((value, idx) => (
                                    <button
                                      type="button"
                                      key={idx}
                                      className={`enum-value enum-value-deprecated ${copiedValue === value ? 'enum-value-copied' : ''}`}
                                      onClick={() => copyToClipboard(value)}
                                      title="Click to copy to clipboard"
                                    >
                                      {copiedValue === value ? (
                                        '✓ Copied!'
                                      ) : matchedEnumSet.has(value) ? (
                                        <HighlightedText text={value} query={searchTerm} />
                                      ) : (
                                        value
                                      )}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {propData.pattern && (
                          <div className="method-list-item-label-pattern">
                            <span className="pattern-label">Pattern:</span>
                            <button
                              type="button"
                              className={`pattern-value ${copiedValue === propData.pattern ? 'pattern-value-copied' : ''}`}
                              onClick={() => copyToClipboard(propData.pattern!)}
                              title="Click to copy pattern to clipboard"
                            >
                              {copiedValue === propData.pattern ? (
                                '✓ Copied!'
                              ) : patternMatch ? (
                                <HighlightedText text={propData.pattern} query={searchTerm} />
                              ) : (
                                propData.pattern
                              )}
                            </button>
                          </div>
                        )}
                        {propData.format && (
                          <div className="method-list-item-label-format">
                            <span className="format-label">Format:</span>
                            <button
                              type="button"
                              className={`format-value format-link ${copiedValue === propData.format ? 'format-value-copied' : ''}`}
                              onClick={() => scrollToCommonPattern(propData.format!)}
                              title="Click to view format details in Common Patterns section"
                            >
                              {formatMatch ? (
                                <HighlightedText text={propData.format} query={searchTerm} />
                              ) : (
                                propData.format
                              )}
                            </button>
                          </div>
                        )}
                        <div className="method-list-item-label-description">
                          {descMatch && propData.comment ? (
                            <HighlightedText text={propData.comment} query={searchTerm} />
                          ) : (
                            propData.comment || ''
                          )}
                        </div>

                        {propData.type === 'object' && propData.properties && (
                          <div className="nested-properties-section">
                            <h5>Properties:</h5>
                            {Object.entries(propData.properties)
                              .filter(
                                ([nestedPropName]) =>
                                  showAllFields ||
                                  matchedNestedKeys.size === 0 ||
                                  matchedNestedKeys.has(nestedPropName)
                              )
                              .map(([nestedPropName, nestedPropData]) => {
                                const { patterns, conditionalPatterns } =
                                  getPropertyPatterns(nestedPropName);
                                const isNestedMatched = matchedNestedKeys.has(nestedPropName);
                                return (
                                  <div
                                    key={nestedPropName}
                                    className={`method-list-item method-list-item-isChild ${isNestedMatched ? 'property-matched' : ''}`}
                                  >
                                    <div className="method-list-item-label">
                                      <span className="method-list-item-label-name">
                                        {isNestedMatched ? (
                                          <HighlightedText
                                            text={nestedPropName}
                                            query={searchTerm}
                                            isFuzzy={propertyMatches(cls, propName, 'nested').some(
                                              m => m.nestedPath === nestedPropName && m.isFuzzy
                                            )}
                                          />
                                        ) : (
                                          nestedPropName
                                        )}
                                      </span>
                                    </div>
                                    <div className="method-list-item-label-type">
                                      <span className="property-type-label">Data Type</span>
                                      <span className="property-type-value">
                                        {nestedPropData.oneOf && nestedPropData.oneOf.length > 0
                                          ? nestedPropData.oneOf
                                              .map(
                                                (option: LexiconProperty, _index: number) =>
                                                  `${option.type}${nestedPropData.oneOf && nestedPropData.oneOf.length - 1 > _index ? ' | ' : ''}`
                                              )
                                              .join('')
                                          : formatPropertyType(nestedPropData.type)}
                                      </span>
                                    </div>

                                    {nestedPropData.enum && (
                                      <div className="method-list-item-label-enum">
                                        <span className="enum-label">Possible Values:</span>
                                        <div className="enum-values">
                                          {nestedPropData.enum
                                            .filter((value): value is string => value !== null)
                                            .map((value, idx) => (
                                              <button
                                                type="button"
                                                key={idx}
                                                className={`enum-value ${copiedValue === value ? 'enum-value-copied' : ''}`}
                                                onClick={() => copyToClipboard(value)}
                                                title="Click to copy to clipboard"
                                              >
                                                {copiedValue === value ? (
                                                  '✓ Copied!'
                                                ) : isNestedMatched ? (
                                                  <HighlightedText
                                                    text={value}
                                                    query={searchTerm}
                                                  />
                                                ) : (
                                                  value
                                                )}
                                              </button>
                                            ))}
                                        </div>
                                      </div>
                                    )}

                                    {nestedPropData.pattern && (
                                      <div className="method-list-item-label-pattern">
                                        <span className="pattern-label">Pattern:</span>
                                        <button
                                          type="button"
                                          className={`pattern-value ${copiedValue === nestedPropData.pattern ? 'pattern-value-copied' : ''}`}
                                          onClick={() => copyToClipboard(nestedPropData.pattern!)}
                                          title="Click to copy pattern to clipboard"
                                        >
                                          {copiedValue === nestedPropData.pattern
                                            ? '✓ Copied!'
                                            : nestedPropData.pattern}
                                        </button>
                                      </div>
                                    )}

                                    {patterns.length > 0 && (
                                      <div className="method-list-item-label-patterns">
                                        <span className="pattern-label">Patterns:</span>
                                        <div className="patterns-list-inline">
                                          {patterns.map((pattern, patternIndex) => (
                                            <button
                                              type="button"
                                              key={patternIndex}
                                              className={`pattern-value ${copiedValue === pattern ? 'pattern-value-copied' : ''}`}
                                              onClick={() => copyToClipboard(pattern)}
                                              title="Click to copy pattern to clipboard"
                                            >
                                              {copiedValue === pattern ? '✓ Copied!' : pattern}
                                            </button>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                    {conditionalPatterns.length > 0 && (
                                      <div className="method-list-item-label-description">
                                        <span className="pattern-label">Rules:</span>
                                        <div className="rules-list-inline">
                                          {conditionalPatterns.map(
                                            (conditionalPattern, patternIndex) => (
                                              <div key={patternIndex} className="rule-inline">
                                                {conditionalPattern}
                                              </div>
                                            )
                                          )}
                                        </div>
                                      </div>
                                    )}

                                    {nestedPropData.format && (
                                      <div className="method-list-item-label-format">
                                        <span className="format-label">Format:</span>
                                        <button
                                          type="button"
                                          className={`format-value format-link ${copiedValue === nestedPropData.format ? 'format-value-copied' : ''}`}
                                          onClick={() =>
                                            scrollToCommonPattern(nestedPropData.format!)
                                          }
                                          title="Click to view format details in Common Patterns section"
                                        >
                                          {nestedPropData.format}
                                        </button>
                                      </div>
                                    )}

                                    {nestedPropData.comment && (
                                      <div className="method-list-item-label-description">
                                        <span className="pattern-label">Description:</span>
                                        <div className="description-text">
                                          {isNestedMatched ? (
                                            <HighlightedText
                                              text={nestedPropData.comment}
                                              query={searchTerm}
                                            />
                                          ) : (
                                            nestedPropData.comment
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                          </div>
                        )}

                        {propData.type === 'object' && propData.patternProperties && (
                          <div className="pattern-properties-section">
                            <h5>Pattern Properties:</h5>
                            {Object.entries(propData.patternProperties).map(
                              ([pattern, patternProp]) => {
                                const typedPatternProp = patternProp as LexiconProperty;
                                return (
                                  <div key={pattern} className="pattern-property-item">
                                    <div className="pattern-property-info">
                                      <span className="pattern-key">
                                        Pattern: <code>{pattern}</code>
                                      </span>
                                      <span className="pattern-property-type">
                                        {typedPatternProp.type}
                                      </span>
                                      {typedPatternProp.comment && (
                                        <span className="pattern-property-comment">
                                          {typedPatternProp.comment}
                                        </span>
                                      )}
                                    </div>

                                    {typedPatternProp.items && (
                                      <div className="array-items-info">
                                        <span className="array-items-label">Array Items:</span>
                                        <span className="array-items-type">
                                          {typedPatternProp.items.type}
                                        </span>
                                        {typedPatternProp.minItems && (
                                          <span className="array-min-items">
                                            Min Items: {typedPatternProp.minItems}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              }
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </React.Fragment>
                );
              };

              return (
                <div className="properties-section">
                  <h4>Properties:</h4>
                  <div className="properties-list">
                    {nonDeprecatedProps.map(([propName, propData]) =>
                      renderProperty(propName, propData, false)
                    )}

                    {deprecatedProps.length > 0 && (
                      <div className="deprecated-properties-section">
                        <div className="deprecated-properties-header">
                          <h4 className="deprecated-properties-label">Deprecated Properties:</h4>
                          <button
                            type="button"
                            className="deprecated-properties-toggle"
                            onClick={() =>
                              setExpandedDeprecatedProperties(prev => toggleInSet(prev, clsKey))
                            }
                            aria-label={
                              expandedDeprecatedProperties.has(clsKey)
                                ? 'Collapse deprecated properties'
                                : 'Expand deprecated properties'
                            }
                          >
                            <span className="deprecated-properties-arrow">
                              {expandedDeprecatedProperties.has(clsKey) ? '−' : '+'}
                            </span>
                          </button>
                        </div>

                        {expandedDeprecatedProperties.has(clsKey) && (
                          <div className="deprecated-properties-content">
                            {deprecatedProps.map(([propName, propData]) =>
                              renderProperty(propName, propData, true)
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Relationships Section */}
            {(() => {
              if (!cls.relationships || Object.keys(cls.relationships).length === 0) return null;

              const visibleRels = Object.entries(cls.relationships).filter(([relName]) =>
                shouldShowRelationship(relName)
              );

              if (visibleRels.length === 0) return null;

              const nonDeprecatedRels = visibleRels.filter(
                ([relName]) => !cls.deprecated_relationships?.[relName]
              );
              const deprecatedRels = visibleRels.filter(
                ([relName]) => cls.deprecated_relationships?.[relName] === true
              );

              const renderRelationship = (
                relName: string,
                relData: LexiconRelationship,
                isDeprecated: boolean = false
              ) => {
                const isMatchedRel = matchedRelsSet.has(relName);
                const relNameMatch = findMatch(cls, 'relationship', 'name', relName);
                const relDescMatch = findMatch(cls, 'relationship', 'description', relName);
                const matchedTargets = getMatchedTargetMap(cls, relName);

                return (
                  <div
                    key={relName}
                    className={`method-list-item method-list-item-isChild ${isMatchedRel ? 'property-matched' : ''} ${isDeprecated ? 'relationship-deprecated' : ''}`}
                  >
                    <div className="method-list-item-label">
                      <div className="method-list-item-label-name">
                        <span className="relationship-name">
                          {relNameMatch ? (
                            <HighlightedText
                              text={relName}
                              query={searchTerm}
                              isFuzzy={Boolean(relNameMatch.isFuzzy)}
                            />
                          ) : (
                            relName
                          )}
                        </span>
                      </div>
                      <div className="method-list-item-label-description">
                        {relDescMatch && relData.comment ? (
                          <HighlightedText text={relData.comment} query={searchTerm} />
                        ) : (
                          relData.comment || ''
                        )}
                      </div>
                      {relData.targets && (
                        <div className="relationship-targets">
                          <span className="targets-label">Targets:</span>
                          <div className="targets-list">
                            {relData.targets.map((target: string, idx: number) => (
                              <button
                                type="button"
                                key={idx}
                                className={`relationship-target-link ${copiedValue === target ? 'relationship-target-link-copied' : ''}`}
                                onClick={() => copyToClipboard(target)}
                                title="Click to copy to clipboard"
                              >
                                {copiedValue === target ? (
                                  '✓ Copied!'
                                ) : matchedTargets.has(target) ? (
                                  <HighlightedText
                                    text={target}
                                    query={searchTerm}
                                    isFuzzy={Boolean(matchedTargets.get(target))}
                                  />
                                ) : (
                                  target
                                )}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              };

              return (
                <div className="relationships-section">
                  <h4>Relationships:</h4>
                  <div className="relationships-list">
                    {nonDeprecatedRels.map(([relName, relData]) =>
                      renderRelationship(relName, relData, false)
                    )}

                    {deprecatedRels.length > 0 && (
                      <div className="deprecated-relationships-section">
                        <div className="deprecated-relationships-header">
                          <h4 className="deprecated-relationships-label">
                            Deprecated Relationships:
                          </h4>
                          <button
                            type="button"
                            className="deprecated-relationships-toggle"
                            onClick={() =>
                              setExpandedDeprecatedRelationships(prev => toggleInSet(prev, clsKey))
                            }
                            aria-label={
                              expandedDeprecatedRelationships.has(clsKey)
                                ? 'Collapse deprecated relationships'
                                : 'Expand deprecated relationships'
                            }
                          >
                            <span className="deprecated-relationships-arrow">
                              {expandedDeprecatedRelationships.has(clsKey) ? '−' : '+'}
                            </span>
                          </button>
                        </div>

                        {expandedDeprecatedRelationships.has(clsKey) && (
                          <div className="deprecated-relationships-content">
                            {deprecatedRels.map(([relName, relData]) =>
                              renderRelationship(relName, relData, true)
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="lexicon-viewer">
      {nonDeprecatedClasses.map(cls => renderClass(cls))}

      {deprecatedClasses.length > 0 && (
        <div className="deprecated-classes-section">
          <button
            type="button"
            className="deprecated-classes-toggle"
            onClick={() => setExpandedDeprecatedClasses(prev => !prev)}
            aria-label={
              expandedDeprecatedClasses
                ? 'Collapse deprecated classes'
                : 'Expand deprecated classes'
            }
          >
            <span className="deprecated-classes-label">Deprecated Classes:</span>
            <span className="deprecated-classes-arrow">
              {expandedDeprecatedClasses ? '−' : '+'}
            </span>
          </button>

          {expandedDeprecatedClasses && (
            <div className="deprecated-classes-content">
              {deprecatedClasses.map(cls => renderClass(cls))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default LexiconClassViewer;
