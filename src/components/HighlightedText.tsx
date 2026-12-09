import React from 'react';
import { getHighlightRanges } from '../services/searchService';

interface HighlightedTextProps {
  text: string;
  query?: string;
  isFuzzy?: boolean;
}

const HighlightedText: React.FC<HighlightedTextProps> = ({ text, query, isFuzzy = false }) => {
  if (!text) return null;
  if (!query) return <span>{text}</span>;

  const ranges = getHighlightRanges(text, query);
  if (ranges.length === 0) {
    return isFuzzy ? (
      <span>
        <mark className="bg-transparent underline decoration-dotted underline-offset-4">
          {text}
        </mark>
      </span>
    ) : (
      <span>{text}</span>
    );
  }

  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  ranges.forEach(([start, end], idx) => {
    if (start > cursor) {
      nodes.push(<React.Fragment key={`t-${idx}`}>{text.slice(cursor, start)}</React.Fragment>);
    }
    nodes.push(<mark key={`m-${idx}`}>{text.slice(start, end)}</mark>);
    cursor = end;
  });
  if (cursor < text.length) {
    nodes.push(<React.Fragment key="t-end">{text.slice(cursor)}</React.Fragment>);
  }

  return <span>{nodes}</span>;
};

export default HighlightedText;
