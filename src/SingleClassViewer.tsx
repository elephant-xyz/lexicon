import React, { useEffect, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import dataService from './services/dataService';
import LexiconClassViewer from './components/LexiconClassViewer';
import ClassLink from './components/ClassLink';
import HighlightedText from './components/HighlightedText';
import { cn, groupPath, linkClass, proseClass, sectionClass, titleClass } from '@/lib/utils';

// Class, relationship, data groups: one grid for the column heads and every row
const columns = 'md:grid md:grid-cols-[minmax(0,3fr)_minmax(0,4fr)_minmax(0,4fr)] md:gap-x-6';

interface SingleClassViewerProps {
  className: string;
  /** The active search; a class it does not match is shown in full. */
  searchTerm?: string;
}

/** One class in the detail pane: its definition, then every relationship out of it and into it. */
const SingleClassViewer: React.FC<SingleClassViewerProps> = ({ className, searchTerm = '' }) => {
  const { hash, search } = useLocation();
  // Usually one; a few names are defined in more than one container
  const definitions = useMemo(() => dataService.getClassesByName(className), [className]);

  // Land on what the URL hash names; a property row is marked briefly, a whole list is not
  useEffect(() => {
    const target = hash ? document.getElementById(hash.slice(1)) : null;
    if (!target) return;

    if (target.tagName !== 'SECTION') target.classList.add('anchor-target');
    target.scrollIntoView();
    const timer = setTimeout(() => target.classList.remove('anchor-target'), 2500);
    return () => {
      clearTimeout(timer);
      target.classList.remove('anchor-target');
    };
  }, [className, hash]);

  const viewerClasses = useMemo(() => {
    const matched = searchTerm ? dataService.filterClassesForSearch(definitions, searchTerm) : [];
    return matched.length > 0 ? matched : definitions;
  }, [definitions, searchTerm]);
  const isMatch = viewerClasses !== definitions;

  const relationshipLists = useMemo(() => {
    if (definitions.length === 0) return [];
    const { outbound, inbound } = dataService.getClassRelationships(className);
    return [
      { id: 'outbound-relationships', label: 'Outbound relationships', edges: outbound },
      { id: 'inbound-relationships', label: 'Inbound relationships', edges: inbound },
    ].filter(list => list.edges.length > 0);
  }, [definitions, className]);

  if (definitions.length === 0) {
    const suggestions = dataService.suggestClassNames(className);
    return (
      <div data-slot="error-message" className="max-w-[60ch]">
        <h2 className={titleClass}>Class Not Found</h2>
        <p className="mt-3 text-[17px] break-words text-muted-foreground">
          The class &ldquo;{className}&rdquo; could not be found in the lexicon.
        </p>
        {suggestions.length > 0 && (
          <p data-slot="class-suggestions" className="mt-4">
            Did you mean{' '}
            {suggestions.map((name, idx) => (
              <React.Fragment key={name}>
                {idx > 0 && (idx === suggestions.length - 1 ? ' or ' : ', ')}
                <ClassLink name={name} />
              </React.Fragment>
            ))}
            ?
          </p>
        )}
      </div>
    );
  }

  return (
    <>
      {relationshipLists.length > 0 && (
        <nav aria-label="On this page" className="mb-3 flex flex-wrap gap-x-5">
          {/* Plain fragment links: the browser scrolls and moves the Tab order to the list */}
          {relationshipLists.map(({ id, label }) => (
            <a
              key={id}
              href={`#${id}`}
              className={cn(
                linkClass,
                'inline-flex h-9 items-center text-sm font-semibold text-muted-foreground'
              )}
            >
              {label}
            </a>
          ))}
        </nav>
      )}

      <LexiconClassViewer
        classes={viewerClasses}
        searchTerm={isMatch ? searchTerm : ''}
        expandByDefault
      />

      {relationshipLists.map(({ id, label, edges }) => (
        <section key={id} id={id} aria-labelledby={`${id}-title`} className="scroll-mt-20 pb-8">
          <h3 id={`${id}-title`} className={sectionClass}>
            {label}
          </h3>
          <div
            aria-hidden="true"
            className={`${columns} mt-3 pb-2 text-[13px] font-semibold text-muted-foreground max-md:hidden`}
          >
            <span>Class</span>
            <span>Relationship</span>
            <span>Data groups</span>
          </div>
          <ul data-slot={id} className="divide-y divide-divider border-y border-divider">
            {edges.map(edge => (
              <li
                key={`${edge.name} ${edge.other}`}
                className={`${columns} space-y-2 py-3 text-sm break-words md:space-y-0 md:py-2.5`}
              >
                <div className="text-[15px] font-semibold">
                  <ClassLink name={edge.other} />
                </div>
                <div data-slot="relationship-name">
                  <HighlightedText text={edge.name} query={searchTerm} />
                </div>
                <div className="text-muted-foreground">
                  {edge.groups.length > 0 && <span className="md:sr-only">In </span>}
                  {edge.groups.map((group, idx) => (
                    <React.Fragment key={group}>
                      {idx > 0 && ', '}
                      <Link className={linkClass} to={{ pathname: groupPath(group), search }}>
                        {group.trim()}
                      </Link>
                    </React.Fragment>
                  ))}
                </div>
                {edge.comment && (
                  <p className={cn(proseClass, 'col-span-full md:mt-1')}>{edge.comment}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
};

export default SingleClassViewer;
