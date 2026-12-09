import React from 'react';
import { getHighlightRanges } from '../services/searchService';

interface HighlightedTextProps {
  text: string;
  query?: string;
  isFuzzy?: boolean;
}

/** Text that may wrap after any underscore (snake_case names have no other break point); the characters are unchanged. */
const breakable = (text: string) =>
  text.split('_').flatMap((part, i) => (i ? ['_', <wbr key={i} />, part] : [part]));

const HighlightedText: React.FC<HighlightedTextProps> = ({ text, query, isFuzzy = false }) => {
  if (!text) return null;
  if (!query) return <span>{breakable(text)}</span>;

  const ranges = getHighlightRanges(text, query);
  if (ranges.length === 0) {
    return isFuzzy ? (
      <span>
        <mark className="bg-transparent underline decoration-dotted underline-offset-4">
          {breakable(text)}
        </mark>
      </span>
    ) : (
      <span>{breakable(text)}</span>
    );
  }

  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  ranges.forEach(([start, end], idx) => {
    if (start > cursor) {
      nodes.push(
        <React.Fragment key={`t-${idx}`}>{breakable(text.slice(cursor, start))}</React.Fragment>
      );
    }
    nodes.push(<mark key={`m-${idx}`}>{breakable(text.slice(start, end))}</mark>);
    cursor = end;
  });
  if (cursor < text.length) {
    nodes.push(<React.Fragment key="t-end">{breakable(text.slice(cursor))}</React.Fragment>);
  }

  return <span>{nodes}</span>;
};

export default HighlightedText;
