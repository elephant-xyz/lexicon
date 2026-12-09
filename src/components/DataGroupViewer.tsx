import React, { useState, useEffect } from 'react';
import { ArrowRightIcon, ChevronDownIcon, ExternalLinkIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataGroup, DataGroupRelationship } from '../types/lexicon';
import { schemaService } from '../services/schemaService';
import { toggleInSet } from '../utils/toggleInSet';
import { useCopyToClipboard } from '../utils/useCopyToClipboard';
import HighlightedText from './HighlightedText';
import CardHeader from './CardHeader';
import ClassLink from './ClassLink';
import CopyButton from './CopyButton';
import { ItemList, Item, ItemBody } from './ItemList';

/** An external link to a schema or example on IPFS. */
const IpfsLink = ({ cid, children, ...rest }: { cid: string } & React.ComponentProps<'a'>) => (
  <Button asChild variant="link" size="sm" className="px-0">
    <a href={schemaService.getIPFSUrl(cid)} target="_blank" rel="noopener noreferrer" {...rest}>
      {children}
      <ExternalLinkIcon aria-hidden="true" />
    </a>
  </Button>
);

interface DataGroupViewerProps {
  dataGroups: DataGroup[];
  searchTerm?: string;
  /** While searching, expand the first (best) result. False when another section holds the top hit. */
  expandTopHit?: boolean;
  /** The detail pane: every group open, with no collapse control. */
  expandByDefault?: boolean;
}

export const DataGroupViewer: React.FC<DataGroupViewerProps> = ({
  dataGroups,
  searchTerm,
  expandTopHit = true,
  expandByDefault = false,
}) => {
  // Body headings sit one level under the entry's name: an h2 in the detail pane, an h3 in a list
  const Section = expandByDefault ? 'h3' : 'h4';
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [showAllRelsGroups, setShowAllRelsGroups] = useState<Set<string>>(new Set());
  const [expandedDeprecatedRelationships, setExpandedDeprecatedRelationships] = useState<
    Set<string>
  >(new Set());
  const [schemaManifest, setSchemaManifest] = useState<
    Record<string, { ipfsCid: string; type: string }>
  >({});
  const [copiedValue, copyToClipboard] = useCopyToClipboard();

  // Load schema manifest
  useEffect(() => {
    schemaService.getManifest().then(manifest => {
      setSchemaManifest(manifest);
    });
  }, []);

  // Auto-expand the top search hit and any deprecated relationships that matched
  useEffect(() => {
    const newExpanded = new Set<string>();
    const newExpandedDeprecated = new Set<string>();

    if (searchTerm) {
      if (expandTopHit && dataGroups.length > 0) newExpanded.add(dataGroups[0].label);

      dataGroups.forEach(group => {
        const matchedRelKeys = new Set(
          (group._searchMatches || []).filter(m => m.type === 'relationship').map(m => m.value)
        );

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
  }, [searchTerm, dataGroups, expandTopHit]);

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

  if (dataGroups.length === 0) return null;

  return (
    <ItemList>
      {dataGroups.map(group => {
        const isExpanded = expandByDefault || expandedGroups.has(group.label);
        const matches = matchesOf(group);
        const matchedRelKeys = getMatchedRelKeys(group);
        const showAllRels =
          !searchTerm || showAllRelsGroups.has(group.label) || matchedRelKeys.size === 0;
        const labelMatch = matches.find(m => m.type === 'class' && m.field === 'type');
        const matchSummary = getMatchSummary(group);
        const classCount = new Set(group.relationships.flatMap(rel => [rel.from, rel.to])).size;
        const bodyId = `group-body-${group.label.replace(/\s+/g, '_')}`;
        const deprecatedExpanded = expandedDeprecatedRelationships.has(group.label);

        // "Data Group Schema:" / "JSON Example:" line: the IPFS link and the CID to copy
        const renderIpfsLine = (label: string, cid: string, what: 'schema' | 'example') => (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-sm font-semibold text-muted-foreground">{label}</span>
            <IpfsLink
              cid={cid}
              title={`Download ${what} from IPFS`}
              aria-label={`Download from IPFS: ${group.label} ${what}`}
            >
              Download from IPFS
            </IpfsLink>
            <CopyButton
              mono
              value={cid}
              copiedValue={copiedValue}
              onCopy={copyToClipboard}
              title="Click to copy CID to clipboard"
            >
              CID: {cid}
            </CopyButton>
          </div>
        );

        return (
          <Item key={group.label} data-type={group.label}>
            <CardHeader
              name={group.label}
              title={
                <HighlightedText
                  text={group.label}
                  query={labelMatch ? searchTerm : undefined}
                  isFuzzy={Boolean(labelMatch?.isFuzzy)}
                />
              }
              meta={`${classCount} ${classCount === 1 ? 'class' : 'classes'}, ${group.relationships.length} ${group.relationships.length === 1 ? 'relationship' : 'relationships'}`}
              isExpanded={isExpanded}
              onToggle={
                expandByDefault
                  ? undefined
                  : () => setExpandedGroups(prev => toggleInSet(prev, group.label))
              }
              bodyId={bodyId}
            >
              {matchSummary && <Badge>{matchSummary}</Badge>}
            </CardHeader>

            {isExpanded && (
              <ItemBody id={bodyId} className="space-y-5">
                {(() => {
                  const groupKey = group.label.replace(/\s+/g, '_');
                  const schemaInfo = schemaManifest[groupKey];
                  const exampleKey = `${groupKey}_example`;
                  const exampleCid = schemaManifest[exampleKey]?.ipfsCid;
                  const hasBoilerplate =
                    Boolean(schemaInfo && schemaInfo.type === 'dataGroup') ||
                    Boolean(group.example);

                  if (!hasBoilerplate) return null;

                  const exampleJson = JSON.stringify(group.example, null, 2);
                  const boilerplateContent = (
                    <div className="space-y-2">
                      {schemaInfo &&
                        schemaInfo.type === 'dataGroup' &&
                        renderIpfsLine('Data Group Schema:', schemaInfo.ipfsCid, 'schema')}

                      {group.example &&
                        (exampleCid ? (
                          renderIpfsLine('JSON Example:', exampleCid, 'example')
                        ) : (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <Section className="text-sm font-bold">JSON Example:</Section>
                              <CopyButton
                                value={exampleJson}
                                copiedValue={copiedValue}
                                onCopy={copyToClipboard}
                                title="Click to copy example to clipboard"
                                className="font-sans"
                              >
                                Copy Example
                              </CopyButton>
                            </div>
                            <pre className="overflow-x-auto rounded-md bg-secondary p-4 font-mono text-[13px]">
                              {exampleJson}
                            </pre>
                          </div>
                        ))}
                    </div>
                  );

                  if (searchTerm) {
                    return (
                      <details>
                        <summary className="w-fit cursor-pointer rounded-sm py-2 text-sm font-semibold">
                          Schema &amp; Example
                        </summary>
                        {boilerplateContent}
                      </details>
                    );
                  }

                  return boilerplateContent;
                })()}

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Section className="text-sm font-bold">Relationships:</Section>
                    {searchTerm &&
                      matchedRelKeys.size > 0 &&
                      group.relationships.length > matchedRelKeys.size && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          data-slot="search-show-all-toggle"
                          aria-expanded={showAllRels}
                          onClick={() =>
                            setShowAllRelsGroups(prev => toggleInSet(prev, group.label))
                          }
                        >
                          {showAllRels
                            ? `Show matches only (${matchedRelKeys.size})`
                            : `Show all ${group.relationships.length} relationships`}
                        </Button>
                      )}
                  </div>
                  <div data-slot="relationships-list">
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

                      const renderRelationship = (rel: DataGroupRelationship) => {
                        const relKey = `${rel.from}_to_${rel.to}`;
                        const relSchemaInfo = schemaManifest[relKey];
                        const relMatches = matches.filter(
                          m => m.type === 'relationship' && m.value === relKey
                        );
                        const nameMatch = relMatches.find(m => m.field === 'name');
                        const fromMatch = relMatches.find(m => m.field === 'from');
                        const toMatch = relMatches.find(m => m.field === 'to');

                        return (
                          <li
                            key={relKey}
                            className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 py-1.5 text-sm break-words"
                          >
                            <span className="min-w-0">
                              <span className="sr-only">From </span>
                              <ClassLink name={rel.from}>
                                <HighlightedText
                                  text={rel.from}
                                  query={fromMatch ? searchTerm : undefined}
                                  isFuzzy={Boolean(fromMatch?.isFuzzy)}
                                />
                              </ClassLink>
                            </span>
                            <span
                              data-slot="relationship-name"
                              className="min-w-0 text-[13px] break-words text-muted-foreground"
                            >
                              <HighlightedText
                                text={rel.relationship_type || `has_${rel.to}`}
                                query={searchTerm}
                                isFuzzy={Boolean(nameMatch?.isFuzzy)}
                              />
                            </span>
                            <ArrowRightIcon
                              aria-hidden="true"
                              className="size-4 shrink-0 text-muted-foreground"
                            />
                            <span className="min-w-0">
                              <span className="sr-only">To </span>
                              <ClassLink name={rel.to}>
                                <HighlightedText
                                  text={rel.to}
                                  query={toMatch ? searchTerm : undefined}
                                  isFuzzy={Boolean(toMatch?.isFuzzy)}
                                />
                              </ClassLink>
                            </span>
                            {isOneToManyRelationship(rel.relationship_type, group) && (
                              <Badge variant="flag" title="One-to-many relationship (array)">
                                Array
                              </Badge>
                            )}
                            {group.required?.includes(rel.relationship_type) && (
                              <Badge variant="flag" title="This relationship is required">
                                Required
                              </Badge>
                            )}
                            {relSchemaInfo && relSchemaInfo.type === 'relationship' && (
                              <IpfsLink
                                cid={relSchemaInfo.ipfsCid}
                                className="ml-auto"
                                title={`Download ${relKey} schema from IPFS`}
                                aria-label={`Schema for ${relKey}: download from IPFS`}
                              >
                                Schema
                              </IpfsLink>
                            )}
                          </li>
                        );
                      };

                      return (
                        <>
                          <ul className="divide-y divide-divider">
                            {nonDeprecatedRels.map(renderRelationship)}
                          </ul>

                          {deprecatedRels.length > 0 && (
                            <div className="mt-3">
                              <div className="flex items-center gap-1">
                                <Section className="text-sm font-bold">
                                  Deprecated Relationships:
                                </Section>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  data-slot="deprecated-relationships-toggle"
                                  aria-expanded={deprecatedExpanded}
                                  onClick={() =>
                                    setExpandedDeprecatedRelationships(prev =>
                                      toggleInSet(prev, group.label)
                                    )
                                  }
                                  aria-label={
                                    deprecatedExpanded
                                      ? 'Collapse deprecated relationships'
                                      : 'Expand deprecated relationships'
                                  }
                                >
                                  <ChevronDownIcon
                                    aria-hidden="true"
                                    className={cn(
                                      'transition-transform',
                                      deprecatedExpanded && 'rotate-180'
                                    )}
                                  />
                                </Button>
                              </div>

                              {deprecatedExpanded && (
                                <ul className="divide-y divide-divider">
                                  {deprecatedRels.map(renderRelationship)}
                                </ul>
                              )}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </ItemBody>
            )}
          </Item>
        );
      })}
    </ItemList>
  );
};
