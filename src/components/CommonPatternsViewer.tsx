import React from 'react';
import { CommonPattern } from '../types/lexicon';
import { useCopyToClipboard } from '../utils/useCopyToClipboard';
import HighlightedText from './HighlightedText';
import CardHeader from './CardHeader';
import CopyButton from './CopyButton';
import { Item, ItemBody } from './ItemList';

const labelClass = 'text-sm font-semibold text-muted-foreground';

interface CommonPatternsViewerProps {
  pattern: CommonPattern;
  searchTerm?: string;
}

/** A common pattern in the detail pane: open, under its name as the pane's title. */
const CommonPatternsViewer: React.FC<CommonPatternsViewerProps> = ({ pattern, searchTerm }) => {
  const [copiedValue, copyToClipboard] = useCopyToClipboard();

  const fmt = pattern.properties.format || pattern.format;
  const regex = pattern.properties.pattern;

  return (
    <Item data-type={pattern.type}>
      <CardHeader
        name={pattern.type}
        title={<HighlightedText text={pattern.type} query={searchTerm} />}
        meta={pattern.properties.type}
      />
      <ItemBody className="space-y-4">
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
    </Item>
  );
};

export default CommonPatternsViewer;
