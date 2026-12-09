import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Link,
  createSearchParams,
  useLocation,
  useMatch,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import { ArrowLeftIcon } from 'lucide-react';
import dataService from './services/dataService';
import { MIN_SEARCH_LENGTH, matchHint, parseQuery, topScore } from './services/searchService';
import SingleClassViewer from './SingleClassViewer';
import { DataGroupViewer } from './components/DataGroupViewer';
import CommonPatternsViewer from './components/CommonPatternsViewer';
import HighlightedText from './components/HighlightedText';
import { announce } from './utils/a11y';
import SiteHeader from './components/SiteHeader';
import ScrollToTopButton from './components/ScrollToTopButton';
import SearchField from './components/SearchField';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { cn, groupPath, titleClass } from '@/lib/utils';

const DEFAULT_TAG = 'blockchain';

const tags = dataService.getTags();

// A category from the URL is user input: only accept ones that exist
const tagFromUrl = (tag: string | null): string =>
  tag && (tag === 'all' || tags.some(t => t.name === tag)) ? tag : DEFAULT_TAG;

const tagLabel = (tag: string) =>
  tag === 'all' ? 'All Classes' : tag.charAt(0).toUpperCase() + tag.slice(1);

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// A name defined in more than one container is one entry; its page shows every definition
const uniqueTypes = (classes: { type: string }[]) => [...new Set(classes.map(cls => cls.type))];

/**
 * The app shell: the search in the header, every class, data group and pattern in the
 * sidebar, and the one selected entry (`/class/:name`, `/group/:name`, `/pattern/:name`)
 * in the detail pane. `/` shows the first entry of the list.
 */
const AllClassesViewer = () => {
  // The query and category live in the URL (?q=&tag=, defaults omitted) so a refresh, a shared
  // link, or Back restores them. The input keeps local state for typing.
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();
  const selected = useMatch('/:kind/:name')?.params;
  const urlQuery = searchParams.get('q') ?? '';
  const urlTag = tagFromUrl(searchParams.get('tag'));
  const [searchTerm, setSearchTerm] = useState(urlQuery);
  const [selectedTag, setSelectedTag] = useState(urlTag);
  const inSync = useRef({ q: urlQuery, tag: urlTag }); // what state and URL last agreed on

  // State -> URL. A new query or category is a new list, so it leads back to `/`: a history
  // entry when that leaves an entry's page, a replace while typing on the list.
  // Must run before the URL -> state effect below: when the URL changes under us, this one
  // still sees the old state and must find it "in sync" rather than write it back.
  useEffect(() => {
    if (searchTerm === inSync.current.q && selectedTag === inSync.current.tag) return;
    inSync.current = { q: searchTerm, tag: selectedTag };
    const next: Record<string, string> = {};
    if (searchTerm) next.q = searchTerm;
    if (selectedTag !== DEFAULT_TAG) next.tag = selectedTag;
    navigate(
      { pathname: '/', search: createSearchParams(next).toString() },
      { replace: pathname === '/' }
    );
  }, [searchTerm, selectedTag, navigate, pathname]);

  // URL -> state: Back/Forward, or a link that changes the query without leaving the page
  useEffect(() => {
    if (urlQuery === inSync.current.q && urlTag === inSync.current.tag) return;
    inSync.current = { q: urlQuery, tag: urlTag };
    setSearchTerm(urlQuery);
    setSelectedTag(urlTag);
  }, [urlQuery, urlTag]);

  // A new entry starts at its top, unless the URL names a property to land on, and takes the
  // keyboard focus, so Tab continues in the entry and not where the followed link used to be.
  // On a phone the list is its own screen: coming back to the same list lands on the entry just left.
  const navRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const lastEntry = useRef({ pathname, search });
  const isEntryRoute = Boolean(selected);
  useEffect(() => {
    const left = lastEntry.current;
    lastEntry.current = { pathname, search };
    if (isEntryRoute && left.pathname !== pathname) mainRef.current?.focus({ preventScroll: true });
    if (hash) return;
    window.scrollTo({ top: 0 });
    if (
      pathname !== '/' ||
      left.search !== search ||
      window.matchMedia?.('(min-width: 64rem)').matches
    )
      return;
    [...(navRef.current?.querySelectorAll('a') ?? [])]
      .find(link => link.pathname === left.pathname)
      ?.scrollIntoView?.({ block: 'center' });
  }, [pathname, search, hash, isEntryRoute]);

  // Name the entry in the tab title; put the previous title back on the way out
  const selectedName = selected?.name;
  useEffect(() => {
    if (!selectedName) return;
    const previousTitle = document.title;
    document.title = `${selectedName} · Elephant Lexicon`;
    return () => {
      document.title = previousTitle;
    };
  }, [selectedName]);

  const deferredSearchTerm = useDeferredValue(searchTerm);
  const classes = useMemo(
    () =>
      selectedTag === 'all'
        ? dataService.getAllClasses()
        : dataService.getClassesForTag(selectedTag),
    [selectedTag]
  );
  const dataGroups = useMemo(() => dataService.getDataGroupsForTag(selectedTag), [selectedTag]);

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

  const filteredCommonPatterns = useMemo(
    () =>
      isSearchActive
        ? dataService.getCommonPatternsForSearch(trimmedSearch)
        : dataService.getAllCommonPatterns(),
    [isSearchActive, trimmedSearch]
  );

  const classNames = useMemo(() => uniqueTypes(filteredClasses), [filteredClasses]);

  // Matches the selected category hides: the same search run over everything,
  // minus what is already shown. Patterns are not category-scoped.
  const hiddenMatchCount = useMemo(() => {
    if (!isSearchActive || selectedTag === 'all') return 0;
    const everywhere =
      uniqueTypes(dataService.filterClassesForSearch(dataService.getAllClasses(), trimmedSearch))
        .length +
      dataService.filterDataGroupsForSearch(dataService.getDataGroupsForTag('all'), trimmedSearch)
        .length;
    return Math.max(0, everywhere - classNames.length - filteredDataGroups.length);
  }, [classNames, filteredDataGroups, isSearchActive, selectedTag, trimmedSearch]);
  const shownCount = classNames.length + filteredDataGroups.length + filteredCommonPatterns.length;

  // The sidebar's groups. While searching, the group holding the best-scoring match leads
  // (classes win ties: the sort is stable), so the top hit is the first link.
  const sections = [
    {
      kind: 'class',
      label: 'Classes',
      items: filteredClasses,
      // While searching, each class says where it matched
      entries: classNames.map(type => ({
        name: type,
        to: `/class/${type}`,
        hint: matchHint(filteredClasses.find(cls => cls.type === type)?._searchMatches),
      })),
    },
    {
      kind: 'group',
      label: 'Data groups',
      items: filteredDataGroups,
      entries: filteredDataGroups.map(group => ({
        name: group.label.trim(),
        to: groupPath(group.label),
        hint: undefined,
      })),
    },
    {
      kind: 'pattern',
      label: 'Patterns',
      items: filteredCommonPatterns,
      entries: filteredCommonPatterns.map(pattern => ({
        name: pattern.type,
        to: `/pattern/${pattern.type}`,
        hint: undefined,
      })),
    },
  ].filter(section => section.items.length > 0);
  if (isSearchActive) sections.sort((a, b) => topScore(b.items) - topScore(a.items));

  // What the detail pane shows: the entry in the URL, else the first one listed
  const kind = selected?.kind ?? sections[0]?.kind;
  const name = selected?.name ?? sections[0]?.entries[0].name;

  // An entry the search matches is shown with its matches; any other is shown in full
  const shownGroup = useMemo(() => {
    if (kind !== 'group') return undefined;
    const named = (group: { label: string }) => group.label.trim() === name;
    const match = filteredDataGroups.find(named);
    const group = match ?? dataService.getAllDataGroups().find(named);
    return group && { group, searchTerm: match ? activeSearchTerm : '' };
  }, [kind, name, filteredDataGroups, activeSearchTerm]);
  const shownPattern = useMemo(() => {
    if (kind !== 'pattern') return undefined;
    const match = filteredCommonPatterns.find(pattern => pattern.type === name);
    const pattern = match ?? dataService.getAllCommonPatterns().find(p => p.type === name);
    return pattern && { pattern, searchTerm: match ? activeSearchTerm : '' };
  }, [kind, name, filteredCommonPatterns, activeSearchTerm]);

  // Keep the current entry's link in view when a link in the detail pane changes it.
  // Not on `/`: its entry is the first link, and a phone's list has its own position to keep.
  useEffect(() => {
    if (!isEntryRoute) return;
    navRef.current?.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'nearest' });
  }, [isEntryRoute, kind, name]);

  // Screen readers hear the result count once typing settles, not on every keystroke
  const resultCount = [
    filteredDataGroups.length > 0 && count(filteredDataGroups.length, 'data group'),
    count(classNames.length, 'class', 'classes'),
    filteredCommonPatterns.length > 0 && count(filteredCommonPatterns.length, 'pattern'),
  ]
    .filter(Boolean)
    .join(', ');
  useEffect(() => {
    const timer = setTimeout(
      () =>
        announce(
          hiddenMatchCount > 0
            ? `${resultCount}, ${hiddenMatchCount} more in All Classes`
            : resultCount
        ),
      500
    );
    return () => clearTimeout(timer);
  }, [resultCount, hiddenMatchCount]);

  const trimmedInput = searchTerm.trim();
  const isShortInput = trimmedInput.length > 0 && parseQuery(trimmedInput) === null;
  const selectedTagLabel = tagLabel(selectedTag);

  return (
    <>
      <SiteHeader>
        <div role="search" className="max-w-xl">
          <label htmlFor="search-input" className="sr-only">
            Search
          </label>
          <SearchField
            id="search-input"
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Search classes, properties, enums, or relationships..."
            className="on-light [&_input]:border-transparent"
          />
        </div>
      </SiteHeader>

      <div className="lg:flex lg:items-start">
        {/* On a phone the list and the entry are separate screens: `/` is the list */}
        <nav
          ref={navRef}
          id="lexicon-nav"
          tabIndex={-1}
          aria-label="Lexicon"
          className={cn(
            'px-4 pt-5 pb-10 outline-none sm:px-6 lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] lg:w-76 lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-divider lg:px-4',
            selected && 'max-lg:hidden'
          )}
        >
          <label htmlFor="tag-select" className="sr-only">
            Category
          </label>
          <NativeSelect
            id="tag-select"
            value={selectedTag}
            onChange={e => setSelectedTag(e.target.value)}
            className="w-full"
          >
            <option value="all">All Classes</option>
            {tags.map(tag => (
              <option key={tag.name} value={tag.name}>
                {tagLabel(tag.name)}
              </option>
            ))}
          </NativeSelect>

          <div data-slot="results-info" className="px-3 text-sm text-muted-foreground">
            {isShortInput && (
              <p className="mt-3">
                {trimmedInput.length < MIN_SEARCH_LENGTH
                  ? 'Type 1 more character to filter'
                  : 'Type at least 2 letters or digits to filter'}
              </p>
            )}
            <p className="sr-only">{resultCount}</p>
            {shownCount === 0 && selected && <p className="mt-3">No matches</p>}
            {hiddenMatchCount > 0 && shownCount > 0 && (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="mt-1 px-0"
                onClick={() => setSelectedTag('all')}
              >
                {hiddenMatchCount} more in All Classes
              </Button>
            )}
          </div>

          {sections.map(section => (
            <section key={section.kind} aria-labelledby={`nav-${section.kind}`} className="mt-6">
              <h2
                id={`nav-${section.kind}`}
                className="px-3 pb-1.5 text-[13px] font-semibold text-muted-foreground"
              >
                {section.label}
              </h2>
              <ul>
                {section.entries.map(entry => (
                  <li key={entry.to}>
                    <Link
                      to={{ pathname: entry.to, search }}
                      aria-current={
                        section.kind === kind && entry.name === name ? 'page' : undefined
                      }
                      className="block rounded-md px-3 py-2.5 text-[15px] break-words hover:bg-secondary lg:py-1.5 lg:aria-[current]:bg-accent lg:aria-[current]:font-semibold lg:aria-[current]:text-accent-foreground"
                    >
                      <HighlightedText text={entry.name} query={activeSearchTerm} />
                      {entry.hint && (
                        <span
                          data-slot="match-hint"
                          className="block text-[13px] font-normal text-muted-foreground"
                        >
                          <HighlightedText text={entry.hint} query={activeSearchTerm} />
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>

        <main
          ref={mainRef}
          id="main-content"
          tabIndex={-1}
          className={cn(
            'min-w-0 flex-1 px-4 pt-6 pb-24 outline-none sm:px-6 lg:px-10 lg:pt-8',
            !selected && shownCount > 0 && 'max-lg:hidden'
          )}
        >
          <div className="max-w-[60rem]">
            {selected && (
              <Link
                to={{ pathname: '/', search }}
                className="mb-4 inline-flex h-9 items-center gap-1.5 rounded-sm text-sm font-semibold text-muted-foreground hover:text-foreground lg:hidden"
              >
                <ArrowLeftIcon className="size-4" aria-hidden="true" />
                Back to list
              </Link>
            )}

            {kind === 'class' && name ? (
              <SingleClassViewer className={name} searchTerm={activeSearchTerm} />
            ) : shownGroup ? (
              <DataGroupViewer group={shownGroup.group} searchTerm={shownGroup.searchTerm} />
            ) : shownPattern ? (
              <CommonPatternsViewer
                pattern={shownPattern.pattern}
                searchTerm={shownPattern.searchTerm}
              />
            ) : selected ? (
              <div data-slot="error-message" className="max-w-[60ch]">
                <h2 className={titleClass}>Page not found</h2>
                <p className="mt-3 text-[17px] break-words text-muted-foreground">
                  Nothing in the lexicon is called &ldquo;{selected.name}&rdquo;. Pick an entry from
                  the list.
                </p>
              </div>
            ) : (
              <div data-slot="empty-state" className="max-w-[60ch]">
                <div className={titleClass}>
                  {!isSearchActive
                    ? `No classes in ${selectedTagLabel}`
                    : hiddenMatchCount > 0
                      ? `No matches in ${selectedTagLabel}`
                      : 'No matches found'}
                </div>
                <div className="mt-3 text-[17px] break-words text-muted-foreground">
                  {!isSearchActive
                    ? 'Choose another category to browse the lexicon.'
                    : hiddenMatchCount > 0
                      ? `“${trimmedSearch}” has ${hiddenMatchCount} ${hiddenMatchCount === 1 ? 'match' : 'matches'} in All Classes.`
                      : `Nothing in the lexicon matches “${trimmedSearch}”. Check the spelling or clear the search.`}
                </div>
                {isSearchActive && (
                  <Button
                    type="button"
                    className="mt-7"
                    onClick={() =>
                      hiddenMatchCount > 0 ? setSelectedTag('all') : setSearchTerm('')
                    }
                  >
                    {hiddenMatchCount > 0 ? 'Search All Classes' : 'Clear search'}
                  </Button>
                )}
              </div>
            )}
          </div>
        </main>
      </div>

      <ScrollToTopButton />
    </>
  );
};

export default AllClassesViewer;
