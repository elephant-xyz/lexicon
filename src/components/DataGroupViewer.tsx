import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { DataGroup, DataGroupRelationship } from '../types/lexicon';
import { schemaService } from '../services/schemaService';
import { toggleInSet } from '../utils/toggleInSet';
import HighlightedText from './HighlightedText';

interface DataGroupViewerProps {
  dataGroups: DataGroup[];
  searchTerm?: string;
}

const AUTO_EXPAND_LIMIT = 5;

export const DataGroupViewer: React.FC<DataGroupViewerProps> = ({ dataGroups, searchTerm }) => {
  const navigate = useNavigate();
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [showAllRelsGroups, setShowAllRelsGroups] = useState<Set<string>>(new Set());
  const [expandedDeprecatedRelationships, setExpandedDeprecatedRelationships] = useState<
    Set<string>
  >(new Set());
  const [schemaManifest, setSchemaManifest] = useState<
    Record<string, { ipfsCid: string; type: string }>
  >({});
  const [copiedValue, setCopiedValue] = useState<string | null>(null);

  // Load schema manifest
  useEffect(() => {
    schemaService.getManifest().then(manifest => {
      setSchemaManifest(manifest);
    });
  }, []);

  // Auto-expand top matching groups and any deprecated relationships that matched
  useEffect(() => {
    const newExpanded = new Set<string>();
    const newExpandedDeprecated = new Set<string>();

    if (searchTerm) {
      let expandedCount = 0;
      dataGroups.forEach(group => {
        const matchedRelKeys = new Set(
          (group._searchMatches || []).filter(m => m.type === 'relationship').map(m => m.value)
        );
        if (
          expandedCount < AUTO_EXPAND_LIMIT &&
          (matchedRelKeys.size > 0 || dataGroups.length <= 3)
        ) {
          newExpanded.add(group.label);
          expandedCount++;
        }

        const hasDeprecatedRelMatch = group.relationships.some(
          rel =>
            group.deprecated_relationships?.includes(rel.relationship_type) &&
            matchedRelKeys.has(`${rel.from}_to_${rel.to}`)
        );
        if (hasDeprecatedRelMatch) {
          newExpandedDeprecated.add(group.label);
        }
      });
    }

    setExpandedGroups(newExpanded);
    setExpandedDeprecatedRelationships(newExpandedDeprecated);
    setShowAllRelsGroups(new Set());
  }, [searchTerm, dataGroups]);

  const handleClassClick = (className: string) => {
    navigate(`/class/${className}`);
  };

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

  const matchesOf = (group: DataGroup) => (searchTerm && group._searchMatches) || [];

  const getMatchedRelKeys = (group: DataGroup): Set<string> =>
    new Set(
      matchesOf(group)
        .filter(m => m.type === 'relationship')
        .map(m => m.value)
    );

  const isOneToManyRelationship = (relationshipType: string, group: DataGroup): boolean => {
    return group.one_to_many_relationships?.includes(relationshipType) || false;
  };

  const getMatchSummary = (group: DataGroup): string | null => {
    const matches = matchesOf(group);
    if (matches.length === 0) return null;
    const hasLabel = matches.some(m => m.type === 'class');
    const matchedRelCount = getMatchedRelKeys(group).size;

    if (hasLabel && matchedRelCount > 0) {
      return `Matched in label and ${matchedRelCount} relationship${matchedRelCount === 1 ? '' : 's'}`;
    }
    if (matchedRelCount > 0) {
      return `Found in ${matchedRelCount} relationship${matchedRelCount === 1 ? '' : 's'}`;
    }
    return matches.some(m => m.type === 'class' && m.isFuzzy)
      ? 'Approximate label match'
      : 'Matched in label';
  };

  return (
    <div className="lexicon-viewer">
      {dataGroups.map(group => {
        const isExpanded = expandedGroups.has(group.label);
        const matches = matchesOf(group);
        const matchedRelKeys = getMatchedRelKeys(group);
        const showAllRels =
          !searchTerm || showAllRelsGroups.has(group.label) || matchedRelKeys.size === 0;
        const labelMatch = matches.find(m => m.type === 'class' && m.field === 'type');
        const matchSummary = getMatchSummary(group);

        return (
          <div key={group.label} className="method-list-item data-group" data-type={group.label}>
            <div className="method-list-item-label">
              <div className="method-list-item-header">
                <div className="method-list-item-label-name">
                  <HighlightedText
                    text={group.label}
                    query={labelMatch ? searchTerm : undefined}
                    isFuzzy={Boolean(labelMatch?.isFuzzy)}
                  />
                </div>
                <button
                  type="button"
                  className="expand-button"
                  onClick={() => setExpandedGroups(prev => toggleInSet(prev, group.label))}
                  aria-label={isExpanded ? 'Collapse' : 'Expand'}
                >
                  {isExpanded ? '−' : '+'}
                </button>
              </div>
              {matchSummary && <div className="search-match-indicator">{matchSummary}</div>}
            </div>

            {isExpanded && (
              <div className="method-list-item-content">
                {(() => {
                  const groupKey = group.label.replace(/\s+/g, '_');
                  const schemaInfo = schemaManifest[groupKey];
                  const exampleKey = `${groupKey}_example`;
                  const exampleCid = schemaManifest[exampleKey]?.ipfsCid;
                  const hasBoilerplate =
                    Boolean(schemaInfo && schemaInfo.type === 'dataGroup') ||
                    Boolean(group.example);

                  if (!hasBoilerplate) return null;

                  const boilerplateContent = (
                    <>
                      {schemaInfo && schemaInfo.type === 'dataGroup' && (
                        <div className="json-schema-section">
                          <div className="json-schema-link">
                            <span className="json-schema-label">Data Group Schema:</span>
                            <a
                              href={schemaService.getIPFSUrl(schemaInfo.ipfsCid)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ipfs-download-link"
                              title="Download schema from IPFS"
                            >
                              📥 Download from IPFS
                            </a>
                            <button
                              type="button"
                              className={`cid-copy-button ${copiedValue === schemaInfo.ipfsCid ? 'cid-copy-button-copied' : ''}`}
                              onClick={() => copyToClipboard(schemaInfo.ipfsCid)}
                              title="Click to copy CID to clipboard"
                            >
                              {copiedValue === schemaInfo.ipfsCid
                                ? '✓ Copied!'
                                : `CID: ${schemaInfo.ipfsCid}`}
                            </button>
                          </div>
                        </div>
                      )}

                      {group.example &&
                        (exampleCid ? (
                          <div className="json-example-section">
                            <div className="json-example-link">
                              <span className="json-example-label">JSON Example:</span>
                              <a
                                href={schemaService.getIPFSUrl(exampleCid)}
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
                                {copiedValue === exampleCid ? '✓ Copied!' : `CID: ${exampleCid}`}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="json-examples-section">
                            <h4>JSON Example:</h4>
                            <div className="examples-list">
                              <div className="example-item">
                                <div className="example-header">
                                  <span className="example-label">Example</span>
                                </div>
                                <div className="example-content">
                                  <button
                                    type="button"
                                    className="example-copy-button"
                                    onClick={() =>
                                      copyToClipboard(JSON.stringify(group.example, null, 2))
                                    }
                                    title="Click to copy example to clipboard"
                                  >
                                    {copiedValue === JSON.stringify(group.example, null, 2)
                                      ? '✓ Copied!'
                                      : 'Copy Example'}
                                  </button>
                                  <div className="example-json">
                                    <pre>{JSON.stringify(group.example, null, 2)}</pre>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                    </>
                  );

                  if (searchTerm) {
                    return (
                      <details className="search-boilerplate-details">
                        <summary>Schema &amp; Example</summary>
                        <div className="search-boilerplate-content">{boilerplateContent}</div>
                      </details>
                    );
                  }

                  return boilerplateContent;
                })()}

                <div className="relationships-section">
                  <div className="section-heading-row">
                    <h4>Relationships:</h4>
                    {searchTerm &&
                      matchedRelKeys.size > 0 &&
                      group.relationships.length > matchedRelKeys.size && (
                        <button
                          type="button"
                          className="search-show-all-toggle"
                          onClick={() =>
                            setShowAllRelsGroups(prev => toggleInSet(prev, group.label))
                          }
                        >
                          {showAllRels
                            ? `Show matches only (${matchedRelKeys.size})`
                            : `Show all ${group.relationships.length} relationships`}
                        </button>
                      )}
                  </div>
                  <div className="relationships-list">
                    {(() => {
                      const visibleRels = showAllRels
                        ? group.relationships
                        : group.relationships.filter(rel =>
                            matchedRelKeys.has(`${rel.from}_to_${rel.to}`)
                          );

                      const nonDeprecatedRels = visibleRels.filter(
                        rel => !group.deprecated_relationships?.includes(rel.relationship_type)
                      );
                      const deprecatedRels = visibleRels.filter(rel =>
                        group.deprecated_relationships?.includes(rel.relationship_type)
                      );

                      const renderRelationship = (
                        rel: DataGroupRelationship,
                        isDeprecated: boolean = false
                      ) => {
                        const relKey = `${rel.from}_to_${rel.to}`;
                        const relSchemaInfo = schemaManifest[relKey];
                        const isMatchedRel = matchedRelKeys.has(relKey);
                        const relMatches = matches.filter(
                          m => m.type === 'relationship' && m.value === relKey
                        );
                        const nameMatch = relMatches.find(m => m.field === 'name');
                        const fromMatch = relMatches.find(m => m.field === 'from');
                        const toMatch = relMatches.find(m => m.field === 'to');

                        return (
                          <div
                            key={relKey}
                            className={`method-list-item method-list-item-isChild ${isMatchedRel ? 'property-matched' : ''} ${isDeprecated ? 'relationship-deprecated' : ''}`}
                          >
                            <div className="method-list-item-label">
                              <div className="method-list-item-label-name">
                                <HighlightedText
                                  text={rel.relationship_type || `has_${rel.to}`}
                                  query={searchTerm}
                                  isFuzzy={Boolean(nameMatch?.isFuzzy)}
                                />
                                {isOneToManyRelationship(rel.relationship_type, group) && (
                                  <span
                                    className="array-indicator"
                                    title="One-to-many relationship (array)"
                                  >
                                    [Array]
                                  </span>
                                )}
                                {group.required?.includes(rel.relationship_type) && (
                                  <span
                                    className="required-badge"
                                    title="This relationship is required"
                                  >
                                    Required
                                  </span>
                                )}
                              </div>
                              <div className="method-list-item-label-description">
                                <div className="relationship-targets-container">
                                  <span className="relationship-targets-label">Links to</span>
                                  <span className="relationship-from">
                                    From
                                    <button
                                      type="button"
                                      className="relationship-target-link"
                                      onClick={() => handleClassClick(rel.from)}
                                      title={`Navigate to ${rel.from} class`}
                                    >
                                      <HighlightedText
                                        text={rel.from}
                                        query={fromMatch ? searchTerm : undefined}
                                        isFuzzy={Boolean(fromMatch?.isFuzzy)}
                                      />
                                    </button>
                                  </span>
                                  <span className="relationship-arrow">→</span>
                                  <span className="relationship-to">
                                    To
                                    <button
                                      type="button"
                                      className="relationship-target-link"
                                      onClick={() => handleClassClick(rel.to)}
                                      title={`Navigate to ${rel.to} class`}
                                    >
                                      <HighlightedText
                                        text={rel.to}
                                        query={toMatch ? searchTerm : undefined}
                                        isFuzzy={Boolean(toMatch?.isFuzzy)}
                                      />
                                    </button>
                                  </span>
                                </div>
                                {relSchemaInfo && relSchemaInfo.type === 'relationship' && (
                                  <div className="relationship-schema-link">
                                    <a
                                      href={schemaService.getIPFSUrl(relSchemaInfo.ipfsCid)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="ipfs-download-link"
                                      title={`Download ${relKey} schema from IPFS`}
                                    >
                                      📥 Schema
                                    </a>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      };

                      return (
                        <>
                          {nonDeprecatedRels.map(rel => renderRelationship(rel, false))}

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
                                    setExpandedDeprecatedRelationships(prev =>
                                      toggleInSet(prev, group.label)
                                    )
                                  }
                                  aria-label={
                                    expandedDeprecatedRelationships.has(group.label)
                                      ? 'Collapse deprecated relationships'
                                      : 'Expand deprecated relationships'
                                  }
                                >
                                  <span className="deprecated-relationships-arrow">
                                    {expandedDeprecatedRelationships.has(group.label) ? '−' : '+'}
                                  </span>
                                </button>
                              </div>

                              {expandedDeprecatedRelationships.has(group.label) && (
                                <div className="deprecated-relationships-content">
                                  {deprecatedRels.map(rel => renderRelationship(rel, true))}
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
