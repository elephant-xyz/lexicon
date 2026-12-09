import React, { useEffect, useState } from 'react';
import { CommonPattern } from '../types/lexicon';
import { toggleInSet } from '../utils/toggleInSet';
import { useCopyToClipboard } from '../utils/useCopyToClipboard';
import HighlightedText from './HighlightedText';
import CardHeader from './CardHeader';
import CopyButton from './CopyButton';
import { ItemList, Item, ItemBody } from './ItemList';

const labelClass = 'text-sm font-semibold text-muted-foreground';

interface CommonPatternsViewerProps {
  patterns: CommonPattern[];
  searchTerm?: string;
  /** While searching, expand the first (best) result. False when another section holds the top hit. */
  expandTopHit?: boolean;
  /** The detail pane: every pattern open, with no collapse control. */
  expandByDefault?: boolean;
}

const CommonPatternsViewer: React.FC<CommonPatternsViewerProps> = ({
  patterns,
  searchTerm,
  expandTopHit = true,
  expandByDefault = false,
}) => {
  const [copiedValue, copyToClipboard] = useCopyToClipboard();
  const [expandedPatterns, setExpandedPatterns] = useState<Set<string>>(new Set());

  // Auto-expand the top search hit; collapse when search clears
  useEffect(() => {
    setExpandedPatterns(
      new Set(searchTerm && expandTopHit ? patterns.slice(0, 1).map(p => p.type) : [])
    );
  }, [searchTerm, patterns, expandTopHit]);

  if (patterns.length === 0) {
    return (
      <div data-slot="no-results" className="text-sm text-muted-foreground">
        <p>No common patterns found.</p>
      </div>
    );
  }

  return (
    <ItemList>
      {patterns.map(pattern => {
        const isExpanded = expandByDefault || expandedPatterns.has(pattern.type);
        const fmt = pattern.properties.format || pattern.format;
        const regex = pattern.properties.pattern;
        const bodyId = `pattern-body-${pattern.type}`;
        return (
          <Item key={pattern.type} data-type={pattern.type}>
            <CardHeader
              name={pattern.type}
              title={<HighlightedText text={pattern.type} query={searchTerm} />}
              meta={pattern.properties.type}
              description={pattern.properties.description}
              isExpanded={isExpanded}
              onToggle={
                expandByDefault
                  ? undefined
                  : () => setExpandedPatterns(prev => toggleInSet(prev, pattern.type))
              }
              bodyId={bodyId}
            />
            {isExpanded && (
              <ItemBody id={bodyId} className="space-y-4">
                <p className="max-w-[68ch] text-[17px] leading-relaxed text-pretty">
                  <HighlightedText text={pattern.properties.description} query={searchTerm} />
                </p>
                {(fmt || regex) && (
                  <dl className="grid grid-cols-[max-content_minmax(0,1fr)] items-baseline gap-x-4 gap-y-2">
                    {fmt && (
                      <>
                        <dt className={labelClass}>Format:</dt>
                        <dd>
                          <CopyButton
                            value={fmt}
                            copiedValue={copiedValue}
                            onCopy={copyToClipboard}
                            title="Click to copy format to clipboard"
                          >
                            <HighlightedText text={fmt} query={searchTerm} />
                          </CopyButton>
                        </dd>
                      </>
                    )}
                    {regex && (
                      <>
                        <dt className={labelClass}>Pattern:</dt>
                        <dd>
                          <CopyButton
                            mono
                            value={regex}
                            copiedValue={copiedValue}
                            onCopy={copyToClipboard}
                            title="Click to copy pattern to clipboard"
                          >
                            <HighlightedText text={regex} query={searchTerm} />
                          </CopyButton>
                        </dd>
                      </>
                    )}
                  </dl>
                )}
              </ItemBody>
            )}
          </Item>
        );
      })}
    </ItemList>
  );
};

export default CommonPatternsViewer;
