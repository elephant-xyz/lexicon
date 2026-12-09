import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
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
import { useCopyToClipboard } from '../utils/useCopyToClipboard';
import { ChevronDownIcon, ExternalLinkIcon, ScaleIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import HighlightedText from './HighlightedText';
import CardHeader from './CardHeader';
import ClassLink from './ClassLink';
import CopyButton from './CopyButton';
import { ItemList, Item, ItemBody } from './ItemList';

interface LexiconClassViewerProps {
  classes: LexiconClass[];
  searchTerm?: string;
  /** Single-class page: every class stays expanded and has no collapse control. */
  expandByDefault?: boolean;
  /** While searching, expand the first (best) result. False when another section holds the top hit. */
  expandTopHit?: boolean;
}

const SEARCH_ENUM_PREVIEW_LIMIT = 12;
const BROWSE_ENUM_PREVIEW_LIMIT = 50;
const BROWSE_ENUM_INITIAL_COUNT = 24;

const getClassKey = (cls: LexiconClass): string => `${cls.container_name}/${cls.type}`;

const fieldLabel = 'text-[13px] font-semibold text-muted-foreground';
const rows = 'divide-y divide-divider border-t border-divider';
// A property set like a dictionary entry: from md up the term hangs in its own column,
// and everything that defines it runs beside it
const entryRow =
  'flow-root space-y-2 px-2 py-4 md:[&>*:first-child]:float-left md:[&>*:first-child]:w-68 md:[&>*:not(:first-child)]:ml-76';
const nestedRows = 'divide-y divide-divider border-l border-divider pl-4';
const prose = 'max-w-[75ch] text-sm text-muted-foreground';
const linkText =
  'rounded-sm text-[13px] underline decoration-border underline-offset-4 hover:decoration-foreground';
const patternTypes = new Set(dataService.getAllCommonPatterns().map(pattern => pattern.type));
const typeText = 'text-[13px] break-words text-muted-foreground';
const metaRow = 'flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm';
const ruleTerm = 'font-semibold text-foreground';

/** A labelled line under a property name: "Pattern:", "Format:", "Possible Values:". */
const Field = ({ label, children }: { label: React.ReactNode; children: React.ReactNode }) => (
  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1.5">
    <span className={fieldLabel}>{label}</span>
    {children}
  </div>
);

const ToggleIcon = ({ open }: { open: boolean }) => (
  <ChevronDownIcon
    aria-hidden="true"
    className={cn('transition-transform', open && 'rotate-180')}
  />
);

/** The collapsed "Deprecated Properties:" / "Deprecated Relationships:" tail of a list. */
const DeprecatedSection = ({
  label,
  noun,
  as: Heading,
  open,
  onToggle,
  children,
}: {
  label: string;
  /** The level of the list's own heading. */
  as: 'h3' | 'h4';
  noun: 'properties' | 'relationships';
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) => (
  <div>
    <div className="flex items-center gap-1 px-2 py-1">
      <Heading className="text-sm font-bold">{label}</Heading>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        data-slot={`deprecated-${noun}-toggle`}
        aria-expanded={open}
        onClick={onToggle}
        aria-label={`${open ? 'Collapse' : 'Expand'} deprecated ${noun}`}
      >
        <ToggleIcon open={open} />
      </Button>
    </div>
    {open && <div className={rows}>{children}</div>}
  </div>
);

/** A schema or example on IPFS: the gateway link and the CID to copy. */
const IpfsLinks = ({
  href,
  cid,
  name,
  kind,
  copiedValue,
  onCopy,
}: {
  href: string;
  cid: string;
  name: string;
  kind: 'schema' | 'example';
  copiedValue: string | null;
  onCopy: (value: string) => void;
}) => (
  <>
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 rounded-sm underline decoration-border underline-offset-4 hover:decoration-foreground"
      title={`Download ${kind} from IPFS`}
      aria-label={`Download from IPFS: ${name} ${kind}`}
    >
      Download from IPFS
      <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
    </a>
    <CopyButton mono value={cid} copiedValue={copiedValue} onCopy={onCopy}>
      CID: {cid}
    </CopyButton>
  </>
);

const LexiconClassViewer: React.FC<LexiconClassViewerProps> = ({
  classes,
  searchTerm,
  expandByDefault = false,
  expandTopHit = true,
}) => {
  const { search } = useLocation();
  // Body headings sit one level under the entry's name: an h2 in the detail pane, an h3 in a list
  const Section = expandByDefault ? 'h3' : 'h4';
  const SubSection = expandByDefault ? 'h4' : 'h5';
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
  const [copiedValue, copyToClipboard] = useCopyToClipboard();
  const [schemaManifest, setSchemaManifest] = useState<Record<string, { ipfsCid: string }>>({});
  const [isBlockchainClass, setIsBlockchainClass] = useState<Set<string>>(new Set());
  const validationRulesRef = useRef<HTMLElement>(null);

  // Auto-expand the top search hit and reveal matched deprecated items
  useEffect(() => {
    const newExpanded = new Set<string>();
    const newExpandedDeprecatedProps = new Set<string>();
    const newExpandedDeprecatedValues = new Set<string>();
    const newExpandedDeprecatedRels = new Set<string>();

    if (searchTerm) {
      const topHit = expandTopHit && classes.find(cls => !cls.is_deprecated);
      if (topHit) newExpanded.add(getClassKey(topHit));

      classes.forEach(cls => {
        const clsKey = getClassKey(cls);
        const matches = cls._searchMatches || [];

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
  }, [searchTerm, classes, expandTopHit]);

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

  // A format that has a Common Pattern of its own links to it; any other is plain text
  const renderFormat = (format: string, highlighted?: React.ReactNode) => {
    // Pattern types are snake_case; some formats are spelled with a dash ("ipfs-uri")
    const patternType = format.replace(/-/g, '_');
    return patternTypes.has(patternType) ? (
      <Link className={linkText} to={{ pathname: `/pattern/${patternType}`, search }}>
        {highlighted || format}
      </Link>
    ) : (
      <span className="text-[13px]">{highlighted || format}</span>
    );
  };

  const renderEnumChip = (value: string, idx: number, highlight: boolean, className?: string) => (
    <CopyButton
      key={idx}
      data-slot="enum-value"
      icon={false}
      className={className}
      value={value}
      copiedValue={copiedValue}
      onCopy={copyToClipboard}
    >
      {highlight ? <HighlightedText text={value} query={searchTerm} /> : value}
    </CopyButton>
  );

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
  }> => {
    if (!Array.isArray(cls.allOf) || cls.allOf.length === 0) {
      return [];
    }

    const rules: Array<{
      title: string;
      condition: string;
      requirement: string | null;
      restriction: string | null;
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
      });
    }

    return rules;
  };

  const nonDeprecatedClasses = classes.filter(cls => !cls.is_deprecated);
  const deprecatedClasses = classes.filter(cls => cls.is_deprecated);

  const renderClass = (cls: LexiconClass) => {
    const clsKey = getClassKey(cls);
    const isExpanded = expandByDefault || expandedClasses.has(clsKey);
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
    const activePropCount = Object.keys(cls.properties || {}).filter(
      propName => cls.deprecated_properties?.[propName] !== true
    ).length;
    const activeRelCount = Object.keys(cls.relationships || {}).filter(
      relName => cls.deprecated_relationships?.[relName] !== true
    ).length;
    const bodyId = `class-body-${clsKey}`;
    const filterFields = !showAllFields && matchedPropsSet.size + matchedRelsSet.size > 0;
    const isFilteringFields =
      filterFields &&
      (matchedPropsSet.size < totalPropCount || matchedRelsSet.size < totalRelCount);
    const shouldShowProperty = (propName: string): boolean =>
      !filterFields || matchedPropsSet.has(propName);
    const shouldShowRelationship = (relName: string): boolean =>
      !filterFields || matchedRelsSet.has(relName);

    return (
      <Item key={clsKey} data-type={cls.type}>
        <CardHeader
          name={cls.type}
          title={
            <HighlightedText
              text={cls.type}
              query={classNameMatch ? searchTerm : undefined}
              isFuzzy={Boolean(classNameMatch?.isFuzzy)}
            />
          }
          to={`/class/${cls.type}`}
          meta={`${activePropCount} ${activePropCount === 1 ? 'property' : 'properties'}, ${activeRelCount} ${activeRelCount === 1 ? 'relationship' : 'relationships'}`}
          description={cls.description}
          isExpanded={isExpanded}
          onToggle={
            expandByDefault
              ? undefined
              : () => setExpandedClasses(prev => toggleInSet(prev, clsKey))
          }
          bodyId={bodyId}
        >
          {matchSummary && <Badge>{matchSummary}</Badge>}
          {cls.is_deprecated && <Badge variant="secondary">DEPRECATED</Badge>}
        </CardHeader>
        {isExpanded && (
          <ItemBody id={bodyId} className="space-y-5">
            {searchTerm && (isFilteringFields || showAllFields) && (
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <span className="text-sm text-muted-foreground">
                  {showAllFields ? 'Showing full class' : 'Showing matching fields only'}
                </span>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  data-slot="search-show-all-toggle"
                  className="px-0"
                  aria-expanded={showAllFields}
                  onClick={() => setShowAllFieldsClasses(prev => toggleInSet(prev, clsKey))}
                >
                  {showAllFields ? 'Show matches only' : 'Show full class'}
                </Button>
              </div>
            )}

            {cls.description && (
              <p className="max-w-[68ch] text-[17px] leading-relaxed text-pretty">
                {classDescMatch ? (
                  <HighlightedText text={cls.description} query={searchTerm} />
                ) : (
                  cls.description
                )}
              </p>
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
                <div className="space-y-3">
                  {cls.source_url && (
                    <div className="space-y-1 text-sm">
                      <div className={metaRow}>
                        <span className="font-semibold">Source URL:</span>
                        <span className="text-muted-foreground">Type: {cls.source_url.type}</span>
                        <span className="text-muted-foreground">
                          Format: {cls.source_url.format}
                        </span>
                      </div>
                      {cls.source_url.comment && <p className={prose}>{cls.source_url.comment}</p>}
                    </div>
                  )}

                  {hasJsonSchema && (
                    <div className={metaRow}>
                      <span className="font-semibold">JSON Schema:</span>
                      <IpfsLinks
                        href={schemaService.getIPFSUrl(schemaManifest[cls.type].ipfsCid)}
                        cid={schemaManifest[cls.type].ipfsCid}
                        name={cls.type}
                        kind="schema"
                        copiedValue={copiedValue}
                        onCopy={copyToClipboard}
                      />
                    </div>
                  )}

                  {hasSingleExample && (
                    <div className={metaRow}>
                      <span className="font-semibold">JSON Example:</span>
                      <IpfsLinks
                        href={schemaService.getIPFSUrl(
                          schemaManifest[`${cls.type}_example`].ipfsCid
                        )}
                        cid={schemaManifest[`${cls.type}_example`].ipfsCid}
                        name={cls.type}
                        kind="example"
                        copiedValue={copiedValue}
                        onCopy={copyToClipboard}
                      />
                    </div>
                  )}

                  {hasMultipleExamples && cls.examples && (
                    <div className="space-y-3">
                      <Section className="text-sm font-bold">JSON Examples:</Section>
                      {cls.examples.map((example, idx) => {
                        if (cls.type === 'relationship' && 'type' in example) {
                          const exampleType = (example as Record<string, unknown>).type as string;
                          const exampleKey = `${cls.type}_${exampleType}_example`;
                          const exampleCid = schemaManifest[exampleKey]?.ipfsCid;

                          if (exampleCid) {
                            const ipfsUrl = `https://ipfs.filebase.io/ipfs/${exampleCid}`;
                            return (
                              <div key={idx} className={metaRow}>
                                <span className="font-semibold">{exampleType}:</span>
                                <IpfsLinks
                                  href={ipfsUrl}
                                  cid={exampleCid}
                                  name={exampleType}
                                  kind="example"
                                  copiedValue={copiedValue}
                                  onCopy={copyToClipboard}
                                />
                              </div>
                            );
                          }
                        }

                        const serialized = JSON.stringify(example, null, 2);
                        const desc = (example as Record<string, unknown>).description;
                        return (
                          <div key={idx} className="space-y-2">
                            <div className={metaRow}>
                              <span className="font-semibold">Example {idx + 1}:</span>
                              {typeof desc === 'string' && (
                                <span className="text-muted-foreground">{desc}</span>
                              )}
                              <CopyButton
                                value={serialized}
                                copiedValue={copiedValue}
                                onCopy={copyToClipboard}
                                className="ml-auto font-sans font-semibold whitespace-nowrap"
                                aria-label={`Copy Example ${idx + 1}`}
                              >
                                Copy Example
                              </CopyButton>
                            </div>
                            <pre className="overflow-x-auto rounded-md bg-secondary p-4 font-mono text-[13px]">
                              {serialized}
                            </pre>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );

              if (searchTerm && !showAllFields) {
                return (
                  <details>
                    <summary className="cursor-pointer py-2 text-sm font-semibold">
                      Schema &amp; Examples
                    </summary>
                    <div className="mt-2">{boilerplateContent}</div>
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
                  className="space-y-2"
                  ref={validationRulesRef}
                  aria-label="Validation Rules"
                >
                  <Section className="text-sm font-bold">Validation Rules:</Section>
                  <div className={`-mx-2 ${rows}`}>
                    {conditionalRules.map((rule, ruleIdx) => (
                      <div
                        key={ruleIdx}
                        className="space-y-1 px-2 py-3 text-sm text-muted-foreground"
                      >
                        <div className="flex items-center gap-2">
                          <ScaleIcon aria-hidden="true" className="size-4 shrink-0" />
                          <span className="text-[13px] font-semibold break-words text-foreground">
                            {rule.title}
                          </span>
                        </div>
                        <div>
                          <strong className={ruleTerm}>Condition:</strong> {rule.condition}
                        </div>
                        {rule.requirement && (
                          <div>
                            <strong className={ruleTerm}>Required:</strong> {rule.requirement}
                          </div>
                        )}
                        {rule.restriction && (
                          <div>
                            <strong className={ruleTerm}>Disallowed:</strong> {rule.restriction}
                          </div>
                        )}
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
                  <div
                    key={propName}
                    // Deep-link target on the class page only: the lists can show a type twice
                    id={expandByDefault ? `${cls.type}-${propName}` : undefined}
                    className={entryRow}
                  >
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="inline-flex items-baseline md:basis-full">
                        <span
                          data-slot="property-name"
                          className={cn(
                            'text-[15px] font-bold break-words',
                            isDeprecated && 'text-muted-foreground'
                          )}
                        >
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
                        {!cls.is_deprecated && (
                          <Link
                            className="-my-2 -mr-2 inline-flex size-9 items-center justify-center rounded-sm text-sm text-muted-foreground hover:text-foreground"
                            to={{ pathname: `/class/${cls.type}`, hash: `${cls.type}-${propName}` }}
                            aria-label={`Link to ${propName}`}
                            title="Link to this property"
                          >
                            #
                          </Link>
                        )}
                      </span>
                      <span className={typeText}>
                        {typeMatch ? (
                          <HighlightedText
                            text={formatPropertyType(propData.type)}
                            query={searchTerm}
                          />
                        ) : (
                          formatPropertyType(propData.type)
                        )}
                      </span>
                      {cls.required?.includes(propName) && (
                        <Badge variant="flag" title="This field is required">
                          Required
                        </Badge>
                      )}
                    </div>
                    {propData.comment && (
                      <p className={prose}>
                        {descMatch ? (
                          <HighlightedText text={propData.comment} query={searchTerm} />
                        ) : (
                          propData.comment
                        )}
                      </p>
                    )}
                    {activeEnums.length > 0 && (
                      <Field
                        label={
                          <>
                            Possible Values
                            {!isEnumListExpanded && showingMatchedOnly
                              ? ` (${visibleActiveEnums.length} matching of ${activeEnums.length})`
                              : activeEnums.length > BROWSE_ENUM_PREVIEW_LIMIT
                                ? ` (${activeEnums.length})`
                                : ''}
                            :
                          </>
                        }
                      >
                        {visibleActiveEnums.map((value, idx) =>
                          renderEnumChip(value, idx, matchedEnumSet.has(value))
                        )}
                        {canCollapseEnums && (
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            data-slot="search-show-all-toggle"
                            className="-my-1 px-1"
                            aria-expanded={isEnumListExpanded}
                            onClick={() =>
                              setExpandedEnumLists(prev => toggleInSet(prev, propertyKey))
                            }
                          >
                            {isEnumListExpanded
                              ? 'Show fewer'
                              : `Show all ${activeEnums.length} values`}
                          </Button>
                        )}
                      </Field>
                    )}

                    {deprecatedEnums.length > 0 && (
                      <div className="space-y-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          data-slot="deprecated-values-toggle"
                          className={cn('-ml-3.5', fieldLabel)}
                          aria-expanded={isDeprecatedValuesExpanded}
                          onClick={() =>
                            setExpandedDeprecatedValues(prev => toggleInSet(prev, propertyKey))
                          }
                          aria-label={
                            isDeprecatedValuesExpanded
                              ? 'Collapse deprecated values'
                              : 'Expand deprecated values'
                          }
                        >
                          <span>Deprecated Values:</span>
                          <ToggleIcon open={isDeprecatedValuesExpanded} />
                        </Button>

                        {isDeprecatedValuesExpanded && (
                          <div className="flex flex-wrap gap-1.5">
                            {deprecatedEnums.map((value, idx) =>
                              renderEnumChip(
                                value,
                                idx,
                                matchedEnumSet.has(value),
                                'text-muted-foreground'
                              )
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {propData.pattern && (
                      <Field label="Pattern:">
                        <CopyButton
                          mono
                          value={propData.pattern}
                          copiedValue={copiedValue}
                          onCopy={copyToClipboard}
                        >
                          {patternMatch ? (
                            <HighlightedText text={propData.pattern} query={searchTerm} />
                          ) : (
                            propData.pattern
                          )}
                        </CopyButton>
                      </Field>
                    )}
                    {propData.format && (
                      <Field label="Format:">
                        {renderFormat(
                          propData.format,
                          formatMatch && (
                            <HighlightedText text={propData.format} query={searchTerm} />
                          )
                        )}
                      </Field>
                    )}

                    {propData.type === 'object' && propData.properties && (
                      <div data-slot="nested-properties-section" className="space-y-1">
                        <SubSection className="text-sm font-bold">Properties:</SubSection>
                        <div className={nestedRows}>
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
                                <div key={nestedPropName} className="space-y-2 py-2.5">
                                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                                    <span className="text-sm font-bold break-words">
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
                                    <span className={typeText}>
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
                                    <Field label="Possible Values:">
                                      {nestedPropData.enum
                                        .filter((value): value is string => value !== null)
                                        .map((value, idx) =>
                                          renderEnumChip(value, idx, isNestedMatched)
                                        )}
                                    </Field>
                                  )}

                                  {nestedPropData.pattern && (
                                    <Field label="Pattern:">
                                      <CopyButton
                                        mono
                                        value={nestedPropData.pattern}
                                        copiedValue={copiedValue}
                                        onCopy={copyToClipboard}
                                      />
                                    </Field>
                                  )}

                                  {patterns.length > 0 && (
                                    <Field label="Patterns:">
                                      {patterns.map((pattern, patternIndex) => (
                                        <CopyButton
                                          key={patternIndex}
                                          value={pattern}
                                          copiedValue={copiedValue}
                                          onCopy={copyToClipboard}
                                        />
                                      ))}
                                    </Field>
                                  )}

                                  {conditionalPatterns.length > 0 && (
                                    <div className="space-y-1">
                                      <span className={cn('block', fieldLabel)}>Rules:</span>
                                      {conditionalPatterns.map(
                                        (conditionalPattern, patternIndex) => (
                                          <p key={patternIndex} className={prose}>
                                            {conditionalPattern}
                                          </p>
                                        )
                                      )}
                                    </div>
                                  )}

                                  {nestedPropData.format && (
                                    <Field label="Format:">
                                      {renderFormat(nestedPropData.format)}
                                    </Field>
                                  )}

                                  {nestedPropData.comment && (
                                    <Field label="Description:">
                                      <p className={prose}>
                                        {isNestedMatched ? (
                                          <HighlightedText
                                            text={nestedPropData.comment}
                                            query={searchTerm}
                                          />
                                        ) : (
                                          nestedPropData.comment
                                        )}
                                      </p>
                                    </Field>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    {propData.type === 'object' && propData.patternProperties && (
                      <div className="space-y-1">
                        <SubSection className="text-sm font-bold">Pattern Properties:</SubSection>
                        <div className={nestedRows}>
                          {Object.entries(propData.patternProperties).map(
                            ([pattern, patternProp]) => {
                              const typedPatternProp = patternProp as LexiconProperty;
                              return (
                                <div key={pattern} className="space-y-1.5 py-2.5">
                                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                                    <span className={fieldLabel}>
                                      Pattern:{' '}
                                      <code className="font-mono font-normal break-all text-foreground">
                                        {pattern}
                                      </code>
                                    </span>
                                    <span className={typeText}>{typedPatternProp.type}</span>
                                    {typedPatternProp.comment && (
                                      <span className="text-sm text-muted-foreground">
                                        {typedPatternProp.comment}
                                      </span>
                                    )}
                                  </div>

                                  {typedPatternProp.items && (
                                    <Field label="Array Items:">
                                      <span className="text-[13px]">
                                        {typedPatternProp.items.type}
                                      </span>
                                      {typedPatternProp.minItems && (
                                        <span className="text-[13px] text-muted-foreground">
                                          Min Items: {typedPatternProp.minItems}
                                        </span>
                                      )}
                                    </Field>
                                  )}
                                </div>
                              );
                            }
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              };

              return (
                <div className="space-y-2">
                  <Section className="text-sm font-bold">Properties:</Section>
                  <div className={`-mx-2 ${rows}`}>
                    {nonDeprecatedProps.map(([propName, propData]) =>
                      renderProperty(propName, propData, false)
                    )}

                    {deprecatedProps.length > 0 && (
                      <DeprecatedSection
                        as={Section}
                        label="Deprecated Properties:"
                        noun="properties"
                        open={expandedDeprecatedProperties.has(clsKey)}
                        onToggle={() =>
                          setExpandedDeprecatedProperties(prev => toggleInSet(prev, clsKey))
                        }
                      >
                        {deprecatedProps.map(([propName, propData]) =>
                          renderProperty(propName, propData, true)
                        )}
                      </DeprecatedSection>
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

              // The class page lists every relationship, inbound and outbound, itself
              if (visibleRels.length === 0 || expandByDefault) return null;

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
                const relNameMatch = findMatch(cls, 'relationship', 'name', relName);
                const relDescMatch = findMatch(cls, 'relationship', 'description', relName);
                const matchedTargets = getMatchedTargetMap(cls, relName);

                return (
                  <div key={relName} className="space-y-1.5 px-2 py-3">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span
                        data-slot="relationship-name"
                        className={cn(
                          'text-[15px] font-bold break-words',
                          isDeprecated && 'text-muted-foreground'
                        )}
                      >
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
                      {relData.targets && (
                        <Field label="Targets:">
                          <div
                            data-slot="targets-list"
                            className="flex flex-wrap gap-x-3 gap-y-1 text-sm"
                          >
                            {relData.targets.map((target: string, idx: number) => (
                              <ClassLink key={idx} name={target}>
                                {matchedTargets.has(target) ? (
                                  <HighlightedText
                                    text={target}
                                    query={searchTerm}
                                    isFuzzy={Boolean(matchedTargets.get(target))}
                                  />
                                ) : (
                                  target
                                )}
                              </ClassLink>
                            ))}
                          </div>
                        </Field>
                      )}
                    </div>
                    {relData.comment && (
                      <p className={prose}>
                        {relDescMatch ? (
                          <HighlightedText text={relData.comment} query={searchTerm} />
                        ) : (
                          relData.comment
                        )}
                      </p>
                    )}
                  </div>
                );
              };

              return (
                <div className="space-y-2">
                  <Section className="text-sm font-bold">Relationships:</Section>
                  <div data-slot="relationships-list" className={`-mx-2 ${rows}`}>
                    {nonDeprecatedRels.map(([relName, relData]) =>
                      renderRelationship(relName, relData, false)
                    )}

                    {deprecatedRels.length > 0 && (
                      <DeprecatedSection
                        as={Section}
                        label="Deprecated Relationships:"
                        noun="relationships"
                        open={expandedDeprecatedRelationships.has(clsKey)}
                        onToggle={() =>
                          setExpandedDeprecatedRelationships(prev => toggleInSet(prev, clsKey))
                        }
                      >
                        {deprecatedRels.map(([relName, relData]) =>
                          renderRelationship(relName, relData, true)
                        )}
                      </DeprecatedSection>
                    )}
                  </div>
                </div>
              );
            })()}
          </ItemBody>
        )}
      </Item>
    );
  };

  return (
    <div className="space-y-4">
      {nonDeprecatedClasses.length > 0 && (
        <ItemList>{nonDeprecatedClasses.map(cls => renderClass(cls))}</ItemList>
      )}

      {deprecatedClasses.length > 0 && (
        <div className="space-y-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-slot="deprecated-classes-toggle"
            aria-expanded={expandedDeprecatedClasses}
            onClick={() => setExpandedDeprecatedClasses(prev => !prev)}
            aria-label={
              expandedDeprecatedClasses
                ? 'Collapse deprecated classes'
                : 'Expand deprecated classes'
            }
          >
            <span>Deprecated Classes:</span>
            <ToggleIcon open={expandedDeprecatedClasses} />
          </Button>

          {expandedDeprecatedClasses && (
            <ItemList>{deprecatedClasses.map(cls => renderClass(cls))}</ItemList>
          )}
        </div>
      )}
    </div>
  );
};

export default LexiconClassViewer;
