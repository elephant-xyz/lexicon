import React from 'react';

// A string, a number or a literal. Everything between matches is punctuation and whitespace.
const TOKEN = /"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\b(?:true|false|null)\b/g;

const tokenClass = (line: string, token: string, end: number): string => {
  if (token[0] !== '"') return /\d/.test(token) ? 'text-code-number' : 'text-code-literal';
  // JSON.stringify sets the colon right after a key, and never after a string value
  return line[end] === ':' ? 'text-foreground' : 'text-code-string';
};

/**
 * Pretty-printed JSON (`JSON.stringify(value, null, 2)`), coloured by token and shown whole:
 * long lines wrap instead of scrolling, and a wrapped line hangs two columns inside its own indent.
 * The text content is exactly `value`, so selecting and copying it gives the JSON back.
 */
const JsonCode: React.FC<{ value: string }> = ({ value }) => (
  <pre className="rounded-md bg-secondary p-4 font-mono text-[13px] leading-[1.6] wrap-anywhere whitespace-pre-wrap text-muted-foreground">
    {value.split('\n').map((line, i) => {
      const hang = `${line.search(/\S/) + 2}ch`;
      const parts: React.ReactNode[] = [];
      let last = 0;
      for (const match of line.matchAll(TOKEN)) {
        const end = match.index + match[0].length;
        parts.push(
          line.slice(last, match.index),
          <span key={match.index} className={tokenClass(line, match[0], end)}>
            {match[0]}
          </span>
        );
        last = end;
      }
      return (
        <span key={i} className="block" style={{ paddingLeft: hang, textIndent: `-${hang}` }}>
          {parts}
          {line.slice(last)}
          {'\n'}
        </span>
      );
    })}
  </pre>
);

export default JsonCode;
