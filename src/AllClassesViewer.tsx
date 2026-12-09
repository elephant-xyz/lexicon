import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import dataService from './services/dataService';
import { MIN_SEARCH_LENGTH, parseQuery } from './services/searchService';
import LexiconClassViewer from './components/LexiconClassViewer';
import { DataGroupViewer } from './components/DataGroupViewer';
import NavigationHeader from './components/NavigationHeader';
import CommonPatternsViewer from './components/CommonPatternsViewer';
import { LexiconClass, LexiconTag, DataGroup, CommonPattern } from './types/lexicon';

import './styles.css';

const AllClassesViewer = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [classes, setClasses] = useState<LexiconClass[]>([]);
  const [dataGroups, setDataGroups] = useState<DataGroup[]>([]);
  const [commonPatterns, setCommonPatterns] = useState<CommonPattern[]>([]);
  const [selectedTag, setSelectedTag] = useState('blockchain');
  const [tags, setTags] = useState<LexiconTag[]>([]);
  const [showScrollToTop, setShowScrollToTop] = useState(false);

  // Scroll to top when component mounts (e.g., navigating back from a class view)
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const availableTags = dataService.getTags();
    setTags(availableTags);

    // Load common patterns
    const patterns = dataService.getAllCommonPatterns();
    setCommonPatterns(patterns);
  }, []);

  // Scroll detection for scroll-to-top button
  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop;
      setShowScrollToTop(scrollY > 300);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const tagClasses =
      selectedTag === 'all'
        ? dataService.getAllClasses()
        : dataService.getClassesForTag(selectedTag);
    setClasses(tagClasses);

    const tagDataGroups = dataService.getDataGroupsForTag(selectedTag);
    setDataGroups(tagDataGroups);
  }, [selectedTag]);

  const trimmedSearch = deferredSearchTerm.trim();
  const isSearchActive = parseQuery(trimmedSearch) !== null;
  const activeSearchTerm = isSearchActive ? trimmedSearch : '';

  const filteredClasses = useMemo(() => {
    if (!isSearchActive) return classes;
    return dataService.filterClassesForSearch(classes, trimmedSearch);
  }, [classes, isSearchActive, trimmedSearch]);

  const filteredDataGroups = useMemo(() => {
    if (!isSearchActive) return dataGroups;
    return dataService.filterDataGroupsForSearch(dataGroups, trimmedSearch);
  }, [dataGroups, isSearchActive, trimmedSearch]);

  const filteredCommonPatterns = useMemo(() => {
    if (!isSearchActive) return commonPatterns;
    return dataService.getCommonPatternsForSearch(trimmedSearch);
  }, [commonPatterns, isSearchActive, trimmedSearch]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const trimmedInput = searchTerm.trim();
  const isShortInput = trimmedInput.length > 0 && parseQuery(trimmedInput) === null;
  const selectedTagLabel =
    selectedTag === 'all'
      ? 'All Categories'
      : selectedTag.charAt(0).toUpperCase() + selectedTag.slice(1);

  return (
    <div className="search-container">
      <div className="header-section">
        <div className="logo-container">
          <img src="/logoElephant-white.svg" alt="Elephant Logo" className="elephant-logo" />
        </div>
        <h1 className="header-title">Elephant Lexicon</h1>
        <p className="header-subtitle">
          Explore and search through the comprehensive data schema definitions
        </p>
        <div className="external-links">
          <a
            href="https://elephant.xyz"
            target="_blank"
            rel="noopener noreferrer"
            className="external-link"
          >
            <span>elephant.xyz</span>
            <div className="icon-container">
              <div className="icon-left">
                <svg
                  width="25"
                  height="12"
                  viewBox="0 0 25 12"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M25 6L18.1367 11.8799L17.4863 11.1201L22.8789 6.5H0.231445V5.5H22.8789L17.4863 0.879883L18.1367 0.120117L25 6Z"
                    fill="currentColor"
                  />
                </svg>
              </div>
              <div className="icon-right">
                <svg
                  width="25"
                  height="12"
                  viewBox="0 0 25 12"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M25 6L18.1367 11.8799L17.4863 11.1201L22.8789 6.5H0.231445V5.5H22.8789L17.4863 0.879883L18.1367 0.120117L25 6Z"
                    fill="currentColor"
                  />
                </svg>
              </div>
            </div>
          </a>
          <a
            href="https://elephant.xyz/whitepaper"
            target="_blank"
            rel="noopener noreferrer"
            className="external-link"
          >
            <span>Whitepaper</span>
            <div className="icon-container">
              <div className="icon-left">
                <svg
                  width="25"
                  height="12"
                  viewBox="0 0 25 12"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M25 6L18.1367 11.8799L17.4863 11.1201L22.8789 6.5H0.231445V5.5H22.8789L17.4863 0.879883L18.1367 0.120117L25 6Z"
                    fill="currentColor"
                  />
                </svg>
              </div>
              <div className="icon-right">
                <svg
                  width="25"
                  height="12"
                  viewBox="0 0 25 12"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M25 6L18.1367 11.8799L17.4863 11.1201L22.8789 6.5H0.231445V5.5H22.8789L17.4863 0.879883L18.1367 0.120117L25 6Z"
                    fill="currentColor"
                  />
                </svg>
              </div>
            </div>
          </a>
        </div>
      </div>

      <div className="controls-section">
        <div className="controls-grid">
          <div className="tag-selector">
            <label htmlFor="tag-select">Category</label>
            <select
              id="tag-select"
              value={selectedTag}
              onChange={e => setSelectedTag(e.target.value)}
              className="tag-select"
            >
              <option value="all">All Classes</option>
              {tags.map(tag => (
                <option key={tag.name} value={tag.name}>
                  {tag.name.charAt(0).toUpperCase() + tag.name.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <div className="search-bar">
            <label htmlFor="search-input">Search</label>
            <div className="search-input-container">
              <input
                id="search-input"
                type="text"
                placeholder="Search classes, properties, enums, or relationships..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                onKeyDown={e => e.key === 'Escape' && setSearchTerm('')}
                className="search-input"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="clear-search-button"
                  title="Clear search"
                  aria-label="Clear search"
                >
                  ×
                </button>
              )}
            </div>
            {isShortInput && (
              <div className="search-hint">
                {trimmedInput.length < MIN_SEARCH_LENGTH
                  ? 'Type 1 more character to filter'
                  : 'Type at least 2 letters or digits to filter'}
              </div>
            )}
          </div>
        </div>

        <NavigationHeader />
      </div>

      <div className="results-info">
        <span className="results-count">
          {filteredDataGroups.length > 0 &&
            `${filteredDataGroups.length} data ${filteredDataGroups.length === 1 ? 'group' : 'groups'}, `}
          {filteredClasses.length} {filteredClasses.length === 1 ? 'class' : 'classes'}
          {filteredCommonPatterns.length > 0 &&
            `, ${filteredCommonPatterns.length} pattern${filteredCommonPatterns.length === 1 ? '' : 's'}`}
        </span>
        <span>{selectedTag === 'all' ? 'All Categories' : `Category: ${selectedTagLabel}`}</span>
      </div>

      {filteredDataGroups.length === 0 &&
      filteredClasses.length === 0 &&
      filteredCommonPatterns.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-title">No data groups or classes found</div>
          <div className="empty-state-description">
            {isSearchActive
              ? `No data groups, classes, or patterns match “${trimmedSearch}” in ${selectedTagLabel}.`
              : 'No data groups or classes available in the selected category.'}
          </div>
          {isSearchActive && (
            <div className="empty-state-actions">
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="clear-search-button-inline"
              >
                Clear search
              </button>
            </div>
          )}
        </div>
      ) : (
        <div>
          {filteredDataGroups.length > 0 && (
            <div className="data-groups-section">
              <div className="section-separator">
                <div className="separator-line"></div>
                <span className="separator-text">Data Groups</span>
                <div className="separator-line"></div>
              </div>
              <DataGroupViewer dataGroups={filteredDataGroups} searchTerm={activeSearchTerm} />
            </div>
          )}
          {filteredDataGroups.length > 0 && filteredClasses.length > 0 && (
            <div className="section-separator">
              <div className="separator-line"></div>
              <span className="separator-text">Classes</span>
              <div className="separator-line"></div>
            </div>
          )}
          {filteredClasses.length > 0 && (
            <div className="classes-section">
              <LexiconClassViewer classes={filteredClasses} searchTerm={activeSearchTerm} />
            </div>
          )}
          {filteredCommonPatterns.length > 0 && (
            <div className="patterns-section">
              <CommonPatternsViewer
                patterns={filteredCommonPatterns}
                searchTerm={activeSearchTerm}
              />
            </div>
          )}
        </div>
      )}

      {showScrollToTop && (
        <button
          onClick={scrollToTop}
          className="scroll-to-top-button"
          title="Scroll to top"
          aria-label="Scroll to top"
        >
          <div className="icon-container">
            <div className="icon-up">
              <svg
                width="25"
                height="12"
                viewBox="0 0 25 12"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                style={{ transform: 'rotate(-90deg)' }}
              >
                <path
                  d="M25 6L18.1367 11.8799L17.4863 11.1201L22.8789 6.5H0.231445V5.5H22.8789L17.4863 0.879883L18.1367 0.120117L25 6Z"
                  fill="currentColor"
                />
              </svg>
            </div>
            <div className="icon-down">
              <svg
                width="25"
                height="12"
                viewBox="0 0 25 12"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                style={{ transform: 'rotate(-90deg)' }}
              >
                <path
                  d="M25 6L18.1367 11.8799L17.4863 11.1201L22.8789 6.5H0.231445V5.5H22.8789L17.4863 0.879883L18.1367 0.120117L25 6Z"
                  fill="currentColor"
                />
              </svg>
            </div>
          </div>
        </button>
      )}
    </div>
  );
};

export default AllClassesViewer;
