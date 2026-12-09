import React, { useEffect, useState } from 'react';
import { CommonPattern } from '../types/lexicon';
import { toggleInSet } from '../utils/toggleInSet';
import HighlightedText from './HighlightedText';

interface CommonPatternsViewerProps {
  patterns: CommonPattern[];
  searchTerm?: string;
}

const CommonPatternsViewer: React.FC<CommonPatternsViewerProps> = ({ patterns, searchTerm }) => {
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const [expandedPatterns, setExpandedPatterns] = useState<Set<string>>(new Set());

  // Auto-expand matching patterns while searching; collapse when search clears
  useEffect(() => {
    setExpandedPatterns(new Set(searchTerm ? patterns.map(p => p.type) : []));
  }, [searchTerm, patterns]);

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

  const navigateToPattern = (patternType: string) => {
    const patternElement = document.querySelector(`[data-pattern-type="${patternType}"]`);
    if (patternElement) {
      patternElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      patternElement.classList.add('pattern-highlighted');
      setTimeout(() => {
        patternElement.classList.remove('pattern-highlighted');
      }, 2000);
    }
  };

  if (patterns.length === 0) {
    return (
      <div className="no-results">
        <p>No common patterns found.</p>
      </div>
    );
  }

  return (
    <div className="lexicon-viewer">
      <div className="section-separator">
        <div className="separator-line"></div>
        <span className="separator-text">Common Patterns & Formats</span>
        <div className="separator-line"></div>
      </div>
      {patterns.map(pattern => {
        const isExpanded = expandedPatterns.has(pattern.type);
        const fmt = pattern.properties.format || pattern.format;
        return (
          <div
            key={pattern.type}
            className="method-list-item data-group"
            data-type={pattern.type}
            data-pattern-type={fmt}
          >
            <div className="method-list-item-label">
              <div className="method-list-item-header">
                <div className="method-list-item-label-name">
                  <HighlightedText text={pattern.type} query={searchTerm} />
                </div>
                <button
                  type="button"
                  className="expand-button"
                  onClick={() => setExpandedPatterns(prev => toggleInSet(prev, pattern.type))}
                  aria-label={isExpanded ? 'Collapse' : 'Expand'}
                >
                  {isExpanded ? '−' : '+'}
                </button>
              </div>
            </div>
            {isExpanded && (
              <div className="method-list-item-content">
                <div className="pattern-description" style={{ marginBottom: 16 }}>
                  <HighlightedText text={pattern.properties.description} query={searchTerm} />
                </div>
                {fmt && (
                  <div className="pattern-format" style={{ marginBottom: 16 }}>
                    <span className="format-label">Format:</span>
                    <button
                      type="button"
                      className={`format-value ${copiedValue === fmt ? 'format-value-copied' : ''}`}
                      onClick={() => {
                        copyToClipboard(fmt);
                        navigateToPattern(fmt);
                      }}
                      title="Click to copy format and navigate to pattern"
                      style={{ marginLeft: 8 }}
                    >
                      {copiedValue === fmt ? (
                        '✓ Copied!'
                      ) : (
                        <HighlightedText text={fmt} query={searchTerm} />
                      )}
                    </button>
                  </div>
                )}
                {pattern.properties.pattern && (
                  <div className="pattern-regex">
                    <span className="pattern-label">Pattern:</span>
                    <button
                      type="button"
                      className={`pattern-value ${copiedValue === pattern.properties.pattern ? 'pattern-value-copied' : ''}`}
                      onClick={() => copyToClipboard(pattern.properties.pattern!)}
                      title="Click to copy pattern to clipboard"
                      style={{ marginLeft: 8 }}
                    >
                      {copiedValue === pattern.properties.pattern ? (
                        '✓ Copied!'
                      ) : (
                        <HighlightedText text={pattern.properties.pattern} query={searchTerm} />
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default CommonPatternsViewer;
